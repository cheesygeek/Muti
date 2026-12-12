export interface CheckoutSession {
  id: string;
  amount: string;
  checkout_status: "open" | "complete" | "expired";
  payment_status: "processing" | "cancelled" | "succeeded";
  wave_launch_url: string;
  client_reference: string | null;
  last_payment_error?: { code: string; message: string } | null;
}

export interface PayoutResult {
  id: string;
  status: "processing" | "failed" | "succeeded";
  error?: { code: string; message: string };
}

export interface CreateCheckoutParams {
  amount: number; // XOF entier
  clientReference: string;
  successUrl: string;
  errorUrl: string;
}

export interface CreatePayoutParams {
  amount: number; // XOF entier, net de frais pour le destinataire
  mobile: string; // E.164
  name?: string;
  reason?: string;
  clientReference: string;
  idempotencyKey: string;
}

// Erreur technique (reseau, 5xx, refus de l'API). `retryable` : on peut
// rejouer la meme requete (meme cle d'idempotence) sans risque de doublon.
export class WaveError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly code: string | null,
    readonly retryable: boolean
  ) {
    super(message);
  }
}

export interface WaveClient {
  createCheckout(params: CreateCheckoutParams): Promise<CheckoutSession>;
  /** null si la session est introuvable. */
  getCheckout(id: string): Promise<CheckoutSession | null>;
  /** Fait expirer une session ouverte ; sans effet si elle est deja terminee. */
  expireCheckout(id: string): Promise<void>;
  /** Rembourse integralement un paiement recu. */
  refundCheckout(id: string): Promise<void>;
  createPayout(params: CreatePayoutParams): Promise<PayoutResult>;
  getPayout(id: string): Promise<PayoutResult | null>;
}
