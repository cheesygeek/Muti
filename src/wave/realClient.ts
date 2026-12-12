import { createHmac } from "node:crypto";
import { WAVE_API_BASE_URL, WAVE_API_KEY, WAVE_CURRENCY, WAVE_SIGNING_SECRET } from "../config/wave.js";
import {
  WaveError,
  type CheckoutSession,
  type CreateCheckoutParams,
  type CreatePayoutParams,
  type PayoutResult,
  type WaveClient,
} from "./types.js";

// Client du vrai Wave (Checkout API + Payout API, https://docs.wave.com).
// Les montants XOF sont des chaines d'entiers, sans decimales.

interface RawResponse {
  status: number;
  body: any;
}

async function request(method: "GET" | "POST", path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<RawResponse> {
  const payload = body !== undefined ? JSON.stringify(body) : "";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${WAVE_API_KEY}`,
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...extraHeaders,
  };
  if (WAVE_SIGNING_SECRET) {
    // Signature optionnelle : HMAC-SHA256 de "<timestamp><corps>" avec le secret.
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", WAVE_SIGNING_SECRET).update(`${timestamp}${payload}`).digest("hex");
    headers["Wave-Signature"] = `t=${timestamp},v1=${signature}`;
  }
  let res: Response;
  try {
    res = await fetch(`${WAVE_API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? payload : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    throw new WaveError(`Wave injoignable : ${(err as Error).message}`, null, null, true);
  }
  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    /* corps non JSON */
  }
  return { status: res.status, body: parsed };
}

// Wave utilise plusieurs formes d'erreur : {code,message}, {error_code,error_message}
// ou {error:{code,message}}.
function toError(res: RawResponse): WaveError {
  const b = res.body ?? {};
  const code: string | null = b.code ?? b.error_code ?? b.error?.code ?? null;
  const message: string = b.message ?? b.error_message ?? b.error?.message ?? `Wave a repondu ${res.status}`;
  const retryable = res.status === 408 || res.status === 429 || res.status >= 500;
  return new WaveError(`${message}${code ? ` (${code})` : ""}`, res.status, code, retryable);
}

function toPayout(body: any): PayoutResult {
  return {
    id: body.id,
    status: body.status,
    error: body.payout_error ? { code: body.payout_error.error_code, message: body.payout_error.error_message } : undefined,
  };
}

export const realWaveClient: WaveClient = {
  async createCheckout(p: CreateCheckoutParams): Promise<CheckoutSession> {
    const res = await request("POST", "/v1/checkout/sessions", {
      amount: String(p.amount),
      currency: WAVE_CURRENCY,
      client_reference: p.clientReference,
      success_url: p.successUrl,
      error_url: p.errorUrl,
    });
    if (res.status < 200 || res.status >= 300 || !res.body?.id) throw toError(res);
    return res.body as CheckoutSession;
  },

  async getCheckout(id) {
    const res = await request("GET", `/v1/checkout/sessions/${encodeURIComponent(id)}`);
    if (res.status === 404) return null;
    if (res.status !== 200) throw toError(res);
    return res.body as CheckoutSession;
  },

  async expireCheckout(id) {
    const res = await request("POST", `/v1/checkout/sessions/${encodeURIComponent(id)}/expire`);
    // 409 : deja terminee ou expiree, rien a faire.
    if (res.status !== 200 && res.status !== 404 && res.status !== 409) throw toError(res);
  },

  async refundCheckout(id) {
    const res = await request("POST", `/v1/checkout/sessions/${encodeURIComponent(id)}/refund`);
    if (res.status !== 200) throw toError(res);
  },

  async createPayout(p: CreatePayoutParams): Promise<PayoutResult> {
    const res = await request(
      "POST",
      "/v1/payout",
      {
        currency: WAVE_CURRENCY,
        receive_amount: String(p.amount),
        mobile: p.mobile,
        ...(p.name ? { name: p.name.slice(0, 255) } : {}),
        ...(p.reason ? { payment_reason: p.reason.slice(0, 40) } : {}),
        client_reference: p.clientReference,
      },
      { "Idempotency-Key": p.idempotencyKey }
    );
    // Deux cas d'echec : un statut non-200 avec un "code", ou un 200 avec payout_error.
    if (res.status < 200 || res.status >= 300 || !res.body?.id) throw toError(res);
    return toPayout(res.body);
  },

  async getPayout(id) {
    const res = await request("GET", `/v1/payout/${encodeURIComponent(id)}`);
    if (res.status === 404) return null;
    if (res.status !== 200) throw toError(res);
    return toPayout(res.body);
  },
};
