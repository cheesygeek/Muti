import { randomUUID } from "node:crypto";
import { CHECKOUT_TTL_MS } from "../config/wave.js";
import { WEB_URL } from "../config/email.js";
import {
  WaveError,
  type CheckoutSession,
  type CreateCheckoutParams,
  type CreatePayoutParams,
  type PayoutResult,
  type WaveClient,
} from "./types.js";

// Faux Wave pour le mode test : meme interface que le vrai client, etat en
// memoire (perdu au redemarrage : une session en cours devient alors inconnue).
// Les paiements se font sur une page simulee servie par Muti (routes/mockWave.ts).
//
// Pour tester un echec de versement : un numero se terminant par 0666 est refuse.

export interface MockSession extends CheckoutSession {
  success_url: string;
  error_url: string;
  amount_number: number;
  created_at: number;
  refunded: boolean;
}

const sessions = new Map<string, MockSession>();
const payouts = new Map<string, PayoutResult>();
const payoutsByKey = new Map<string, PayoutResult>();

function expireIfDue(s: MockSession): void {
  if (s.checkout_status === "open" && Date.now() - s.created_at > CHECKOUT_TTL_MS) s.checkout_status = "expired";
}

export function getMockSession(id: string): MockSession | undefined {
  const s = sessions.get(id);
  if (s) expireIfDue(s);
  return s;
}

// Simule la reponse du client dans l'app Wave : paiement accepte ou refuse.
export function settleMockSession(id: string, ok: boolean): MockSession | undefined {
  const s = getMockSession(id);
  if (!s || s.checkout_status !== "open") return s;
  if (ok) {
    s.checkout_status = "complete";
    s.payment_status = "succeeded";
  } else {
    s.payment_status = "cancelled";
    s.last_payment_error = { code: "insufficient-funds", message: "Solde insuffisant (simulation)." };
  }
  return s;
}

const publicView = (s: MockSession): CheckoutSession => ({
  id: s.id,
  amount: s.amount,
  checkout_status: s.checkout_status,
  payment_status: s.payment_status,
  wave_launch_url: s.wave_launch_url,
  client_reference: s.client_reference,
  last_payment_error: s.last_payment_error ?? null,
});

export const mockWaveClient: WaveClient = {
  async createCheckout(p: CreateCheckoutParams) {
    const id = `cos-mock-${randomUUID().slice(0, 12)}`;
    const session: MockSession = {
      id,
      amount: String(p.amount),
      amount_number: p.amount,
      checkout_status: "open",
      payment_status: "processing",
      wave_launch_url: `${WEB_URL}/mock-wave/pay/${id}`,
      client_reference: p.clientReference,
      success_url: p.successUrl,
      error_url: p.errorUrl,
      created_at: Date.now(),
      refunded: false,
    };
    sessions.set(id, session);
    return publicView(session);
  },

  async getCheckout(id) {
    const s = getMockSession(id);
    return s ? publicView(s) : null;
  },

  async expireCheckout(id) {
    const s = getMockSession(id);
    if (s && s.checkout_status === "open") s.checkout_status = "expired";
  },

  async refundCheckout(id) {
    const s = getMockSession(id);
    if (!s) throw new WaveError("Session introuvable.", 404, "checkout-session-not-found", false);
    s.refunded = true;
  },

  async createPayout(p: CreatePayoutParams) {
    const replay = payoutsByKey.get(p.idempotencyKey);
    if (replay) return replay;
    const blocked = p.mobile.endsWith("0666");
    const result: PayoutResult = {
      id: `pt-mock-${randomUUID().slice(0, 12)}`,
      status: blocked ? "failed" : "succeeded",
      error: blocked ? { code: "recipient-account-blocked", message: "Compte destinataire bloque (simulation)." } : undefined,
    };
    payouts.set(result.id, result);
    payoutsByKey.set(p.idempotencyKey, result);
    return result;
  },

  async getPayout(id) {
    return payouts.get(id) ?? null;
  },
};
