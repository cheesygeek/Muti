import { db } from "../connection.js";

export type PaymentKind = "funding" | "disbursement" | "repayment" | "lender_payout";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "expired" | "refunded";

export interface Payment {
  id: number;
  kind: PaymentKind;
  direction: "in" | "out";
  loan_id: number;
  user_id: number;
  amount: number;
  status: PaymentStatus;
  client_reference: string;
  idempotency_key: string | null;
  wave_id: string | null;
  checkout_url: string | null;
  attempts: number;
  error: string | null;
  effects_applied_at: string | null;
  created_at: string;
  updated_at: string;
}

export function getPaymentById(id: number): Payment | undefined {
  return db.prepare("SELECT * FROM payments WHERE id = ?").get(id) as Payment | undefined;
}

export function getPaymentByReference(ref: string): Payment | undefined {
  return db.prepare("SELECT * FROM payments WHERE client_reference = ?").get(ref) as Payment | undefined;
}

export function createPayment(p: {
  kind: PaymentKind;
  direction: "in" | "out";
  loanId: number;
  userId: number;
  amount: number;
  clientReference: string;
  idempotencyKey?: string;
}): Payment {
  const info = db
    .prepare(
      `INSERT INTO payments (kind, direction, loan_id, user_id, amount, client_reference, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(p.kind, p.direction, p.loanId, p.userId, p.amount, p.clientReference, p.idempotencyKey ?? null);
  return getPaymentById(info.lastInsertRowid as number)!;
}

// Paiement entrant encore ouvert pour ce pret (une session Wave vit 30 min).
export function getOpenIncomingPayment(loanId: number, kind: "funding" | "repayment"): Payment | undefined {
  return db
    .prepare(
      `SELECT * FROM payments
       WHERE loan_id = ? AND kind = ? AND status = 'pending'
         AND created_at > datetime('now', '-31 minutes')
       ORDER BY id DESC LIMIT 1`
    )
    .get(loanId, kind) as Payment | undefined;
}

export function setPaymentWaveSession(id: number, waveId: string, checkoutUrl: string): void {
  db.prepare(
    `UPDATE payments SET wave_id = ?, checkout_url = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(waveId, checkoutUrl, id);
}

// Transition atomique depuis "pending" : renvoie true pour un seul appelant,
// ce qui garantit que les consequences metier ne sont appliquees qu'une fois.
export function transitionFromPending(id: number, status: PaymentStatus, error?: string | null): boolean {
  const info = db
    .prepare(
      `UPDATE payments SET status = ?, error = COALESCE(?, error), updated_at = datetime('now')
       WHERE id = ? AND status = 'pending'`
    )
    .run(status, error ?? null, id);
  return info.changes === 1;
}

export function setPaymentStatus(id: number, status: PaymentStatus, error?: string | null): void {
  db.prepare(
    `UPDATE payments SET status = ?, error = COALESCE(?, error), updated_at = datetime('now') WHERE id = ?`
  ).run(status, error ?? null, id);
}

export function recordPayoutAttempt(id: number, waveId: string | null, error: string | null): void {
  db.prepare(
    `UPDATE payments SET attempts = attempts + 1, wave_id = COALESCE(?, wave_id), error = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(waveId, error, id);
}

export function markEffectsApplied(id: number): void {
  db.prepare(`UPDATE payments SET effects_applied_at = datetime('now') WHERE id = ?`).run(id);
}

export function listPendingPayments(): Payment[] {
  return db.prepare("SELECT * FROM payments WHERE status = 'pending' ORDER BY id").all() as Payment[];
}

export function listUnappliedSucceededIncoming(): Payment[] {
  return db
    .prepare(
      `SELECT * FROM payments WHERE direction = 'in' AND status = 'succeeded' AND effects_applied_at IS NULL ORDER BY id`
    )
    .all() as Payment[];
}

// Ce que l'utilisateur doit voir : ses paiements en attente + ses versements en cours.
export function listPendingForUser(userId: number): Payment[] {
  return db
    .prepare("SELECT * FROM payments WHERE user_id = ? AND status = 'pending' ORDER BY id DESC")
    .all(userId) as Payment[];
}

export function listRecentPayments(limit = 100): Payment[] {
  return db.prepare("SELECT * FROM payments ORDER BY id DESC LIMIT ?").all(limit) as Payment[];
}

export function getSucceededPayment(loanId: number, kind: PaymentKind): Payment | undefined {
  return db
    .prepare("SELECT * FROM payments WHERE loan_id = ? AND kind = ? AND status = 'succeeded' ORDER BY id DESC LIMIT 1")
    .get(loanId, kind) as Payment | undefined;
}
