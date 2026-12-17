import { randomBytes, randomUUID } from "node:crypto";
import { cancelActiveLoan, getLoanById, type Loan } from "../db/queries/loans.js";
import { getFundingByLoanId } from "../db/queries/fundings.js";
import { getUserById } from "../db/queries/users.js";
import {
  createPayment,
  getOpenIncomingPayment,
  getPaymentById,
  getPaymentByReference,
  getSucceededPayment,
  listPendingPayments,
  listUnappliedSucceededIncoming,
  markEffectsApplied,
  recordPayoutAttempt,
  setPaymentStatus,
  setPaymentWaveSession,
  transitionFromPending,
  type Payment,
} from "../db/queries/payments.js";
import { fundLoan, LoanNotFundableError } from "./fundingService.js";
import { getAmountDue, repayLoan, LoanNotRepayableError } from "./repaymentService.js";
import { splitInterest } from "../config/interestModel.js";
import { MAX_PAYOUT_ATTEMPTS } from "../config/wave.js";
import { WEB_URL } from "../config/email.js";
import { isValidE164 } from "../lib/phone.js";
import { formatXOF } from "../lib/format.js";
import { sendPushToUser } from "../notifications/push.js";
import { wave, WaveError } from "../wave/index.js";

// Circuit de l'argent (Wave) :
//
//   financement : le preteur paie le montant du pret (Checkout) -> le pret est
//                 finance -> Muti verse le montant a l'emprunteur (Payout).
//   remboursement : l'emprunteur paie capital + interets (Checkout) -> le pret
//                 est solde -> Muti reverse capital + 50 % de l'interet au
//                 preteur (Payout). Le reste (30 % + 20 % de l'interet) reste a Muti.
//
// Wave ne documente pas de webhook : on interroge Wave (a la demande quand
// l'utilisateur revient dans l'app, et toutes les minutes en tache de fond).
// Chaque etape est idempotente, pour qu'un plantage ou deux verifications
// simultanees ne produisent jamais de double versement.

export class PaymentUnavailableError extends Error {}

const notify = (userId: number, title: string, body: string, data: Record<string, unknown>): void => {
  sendPushToUser(userId, title, body, data).catch((err) => console.error("Echec de la notification :", err));
};

const returnUrls = () => ({
  successUrl: `${WEB_URL}/app/payment-return`,
  errorUrl: `${WEB_URL}/app/payment-return?status=error`,
});

// ------------------------------------------------------------ Paiements entrants

async function openCheckout(payment: Payment): Promise<Payment> {
  try {
    const session = await wave.createCheckout({
      amount: payment.amount,
      clientReference: payment.client_reference,
      ...returnUrls(),
    });
    setPaymentWaveSession(payment.id, session.id, session.wave_launch_url);
    return getPaymentById(payment.id)!;
  } catch (err) {
    setPaymentStatus(payment.id, "failed", (err as Error).message);
    console.error("Echec de creation de la session de paiement Wave :", err);
    throw new PaymentUnavailableError("Le paiement est momentanément indisponible. Réessayez dans un instant.");
  }
}

export async function startFundingPayment(loanId: number, lenderId: number): Promise<Payment> {
  const loan = getLoanById(loanId);
  if (!loan || loan.status !== "requested" || getFundingByLoanId(loanId)) {
    throw new LoanNotFundableError("Cette demande de prêt n'est plus disponible.");
  }
  const open = getOpenIncomingPayment(loanId, "funding");
  if (open) {
    if (open.user_id === lenderId && open.checkout_url) return open;
    throw new LoanNotFundableError("Cette demande est en cours de financement par un autre prêteur.");
  }
  // Verification + insertion sans attente entre les deux : deux preteurs ne
  // peuvent pas ouvrir un paiement sur la meme demande en meme temps.
  const payment = createPayment({
    kind: "funding",
    direction: "in",
    loanId,
    userId: lenderId,
    amount: loan.amount,
    clientReference: `funding-${loanId}-${randomBytes(4).toString("hex")}`,
  });
  return openCheckout(payment);
}

export async function startRepaymentPayment(loanId: number, borrowerId: number): Promise<Payment> {
  const loan = getLoanById(loanId);
  if (!loan || loan.borrower_id !== borrowerId) throw new LoanNotRepayableError("Prêt introuvable.");
  if (loan.status !== "active" && loan.status !== "late") {
    throw new LoanNotRepayableError("Ce prêt n'est pas remboursable dans son état actuel.");
  }
  const open = getOpenIncomingPayment(loanId, "repayment");
  if (open?.checkout_url) return open;
  const payment = createPayment({
    kind: "repayment",
    direction: "in",
    loanId,
    userId: borrowerId,
    amount: getAmountDue(loan),
    clientReference: `repayment-${loanId}-${randomBytes(4).toString("hex")}`,
  });
  return openCheckout(payment);
}

// Annulation par l'utilisateur d'un paiement qu'il n'a pas finalise : libere la
// demande de pret pour les autres preteurs.
export async function cancelPayment(paymentId: number, userId: number): Promise<Payment> {
  const payment = getPaymentById(paymentId);
  if (!payment || payment.user_id !== userId || payment.direction !== "in") {
    throw new Error("Paiement introuvable.");
  }
  if (payment.status !== "pending") return payment;
  if (payment.wave_id) {
    await wave.expireCheckout(payment.wave_id);
    // Si le client a paye entre-temps, la session est terminee : on la prend en compte.
    const refreshed = await refreshPayment(payment.id);
    return refreshed;
  }
  transitionFromPending(payment.id, "expired");
  return getPaymentById(payment.id)!;
}

// ----------------------------------------------------- Verification aupres de Wave

const inFlight = new Set<number>();

// Met a jour un paiement depuis l'etat reel chez Wave, et applique les
// consequences metier une seule fois. Peut etre appele a tout moment.
export async function refreshPayment(paymentId: number): Promise<Payment> {
  const payment = getPaymentById(paymentId);
  if (!payment) throw new Error("Paiement introuvable.");
  if (inFlight.has(paymentId)) return payment;
  inFlight.add(paymentId);
  try {
    if (payment.direction === "out") {
      if (payment.status === "pending") await processOutgoing(payment.id);
    } else {
      if (payment.status === "pending") await syncIncoming(payment);
      const current = getPaymentById(paymentId)!;
      if (current.status === "succeeded" && !current.effects_applied_at) await applyIncomingEffects(current);
    }
  } finally {
    inFlight.delete(paymentId);
  }
  return getPaymentById(paymentId)!;
}

async function syncIncoming(payment: Payment): Promise<void> {
  if (!payment.wave_id) {
    // La creation de la session a plante apres l'enregistrement : rien a recuperer.
    if (Date.now() - new Date(`${payment.created_at.replace(" ", "T")}Z`).getTime() > 5 * 60_000) {
      transitionFromPending(payment.id, "expired");
    }
    return;
  }
  const session = await wave.getCheckout(payment.wave_id);
  if (!session) {
    // Session inconnue (ex. faux Wave redemarre) : on attend 2 h avant de renoncer.
    if (Date.now() - new Date(`${payment.created_at.replace(" ", "T")}Z`).getTime() > 2 * 3600_000) {
      transitionFromPending(payment.id, "expired", "Session Wave introuvable.");
    }
    return;
  }
  if (session.checkout_status === "complete" && session.payment_status === "succeeded") {
    if (session.amount !== String(payment.amount)) {
      // Ne devrait jamais arriver : on n'applique rien et on alerte.
      console.error(`[ALERTE] Montant Wave inattendu pour le paiement #${payment.id} : ${session.amount} au lieu de ${payment.amount}`);
      transitionFromPending(payment.id, "failed", `Montant inattendu : ${session.amount}`);
      return;
    }
    transitionFromPending(payment.id, "succeeded");
  } else if (session.checkout_status === "expired") {
    transitionFromPending(payment.id, "expired", session.last_payment_error?.message ?? null);
  }
}

async function refundPayment(payment: Payment, reason: string): Promise<void> {
  await wave.refundCheckout(payment.wave_id!);
  setPaymentStatus(payment.id, "refunded", reason);
  markEffectsApplied(payment.id);
  notify(payment.user_id, "Paiement rembourse", `${reason} Votre paiement de ${formatXOF(payment.amount)} vous est rendu.`, {
    type: "payment_refunded",
  });
}

async function applyIncomingEffects(payment: Payment): Promise<void> {
  if (payment.kind === "funding") await applyFundingEffects(payment);
  else if (payment.kind === "repayment") await applyRepaymentEffects(payment);
}

async function applyFundingEffects(payment: Payment): Promise<void> {
  const existing = getFundingByLoanId(payment.loan_id);
  let funded: Loan | undefined;
  if (existing) {
    // Deja traite par une passe precedente (meme preteur) : on poursuit.
    if (existing.lender_id !== payment.user_id) {
      await refundPayment(payment, "Cette demande vient d'etre financee par un autre preteur.");
      return;
    }
    funded = getLoanById(payment.loan_id);
  } else {
    try {
      funded = fundLoan(payment.loan_id, payment.user_id);
      notify(
        funded.borrower_id,
        "Pret finance",
        `Votre demande de ${formatXOF(funded.amount)} a ete financee. Les fonds arrivent sur votre compte Wave.`,
        { loanId: funded.id, type: "loan_funded" }
      );
    } catch (err) {
      if (err instanceof LoanNotFundableError) {
        await refundPayment(payment, "Cette demande n'est plus disponible.");
        return;
      }
      throw err;
    }
  }
  if (funded) {
    // Versement a l'emprunteur : une ligne par pret (reference deterministe).
    const out = ensureOutgoing("disbursement", funded.id, funded.borrower_id, funded.amount);
    await processOutgoing(out.id);
  }
  markEffectsApplied(payment.id);
}

async function applyRepaymentEffects(payment: Payment): Promise<void> {
  let loan = getLoanById(payment.loan_id);
  if (loan && (loan.status === "active" || loan.status === "late")) {
    try {
      loan = repayLoan(loan.id);
    } catch (err) {
      if (!(err instanceof LoanNotRepayableError)) throw err;
    }
  }
  const funding = getFundingByLoanId(payment.loan_id);
  if (loan && loan.status === "repaid" && funding) {
    const { lenderShare } = splitInterest(loan.interest_amount ?? 0);
    const out = ensureOutgoing("lender_payout", loan.id, funding.lender_id, loan.amount + lenderShare);
    await processOutgoing(out.id);
  }
  markEffectsApplied(payment.id);
}

// ------------------------------------------------------------ Paiements sortants

function ensureOutgoing(kind: "disbursement" | "lender_payout", loanId: number, userId: number, amount: number): Payment {
  const reference = `${kind}-${loanId}`;
  const existing = getPaymentByReference(reference);
  if (existing) return existing;
  return createPayment({
    kind,
    direction: "out",
    loanId,
    userId,
    amount,
    clientReference: reference,
    idempotencyKey: randomUUID(),
  });
}

// Envoie (ou reverifie) un versement. La meme cle d'idempotence est reutilisee a
// chaque essai : Wave ne peut donc pas payer deux fois.
export async function processOutgoing(paymentId: number): Promise<void> {
  const payment = getPaymentById(paymentId);
  if (!payment || payment.direction !== "out" || payment.status !== "pending") return;

  const user = getUserById(payment.user_id);
  if (!user || !isValidE164(user.phone_number)) {
    setPaymentStatus(payment.id, "failed", "Numero de telephone du destinataire invalide.");
    await handleFailedPayout(payment, "numero de telephone invalide");
    return;
  }

  try {
    const result = payment.wave_id
      ? await wave.getPayout(payment.wave_id)
      : await wave.createPayout({
          amount: payment.amount,
          mobile: user.phone_number,
          name: [user.first_name, user.last_name].filter(Boolean).join(" ") || undefined,
          reason: payment.kind === "disbursement" ? "Pret Muti" : "Remboursement Muti",
          clientReference: payment.client_reference,
          idempotencyKey: payment.idempotency_key ?? payment.client_reference,
        });
    if (!result) throw new WaveError("Versement introuvable chez Wave.", 404, "not-found", false);

    if (result.status === "succeeded") {
      recordPayoutAttempt(payment.id, result.id, null);
      setPaymentStatus(payment.id, "succeeded");
      markEffectsApplied(payment.id);
      notify(
        payment.user_id,
        payment.kind === "disbursement" ? "Fonds envoyes" : "Remboursement recu",
        `${formatXOF(payment.amount)} ont ete envoyes sur votre compte Wave.`,
        { loanId: payment.loan_id, type: "payout_succeeded" }
      );
    } else if (result.status === "failed") {
      const reason = result.error ? `${result.error.message} (${result.error.code})` : "Versement refuse par Wave.";
      recordPayoutAttempt(payment.id, result.id, reason);
      setPaymentStatus(payment.id, "failed", reason);
      await handleFailedPayout(payment, reason);
    } else {
      // En cours : on reverifiera au prochain passage.
      recordPayoutAttempt(payment.id, result.id, null);
    }
  } catch (err) {
    const retryable = !(err instanceof WaveError) || err.retryable;
    recordPayoutAttempt(payment.id, null, (err as Error).message);
    const attempts = (getPaymentById(payment.id)?.attempts ?? 0);
    if (!retryable || attempts >= MAX_PAYOUT_ATTEMPTS) {
      setPaymentStatus(payment.id, "failed", (err as Error).message);
      await handleFailedPayout(payment, (err as Error).message);
    }
  }
}

// Un versement echoue laisse de l'argent chez Muti.
// - Versement du pret a l'emprunteur : on annule le pret et on rembourse le
//   preteur (son paiement est rendu), automatiquement.
// - Reversement au preteur apres remboursement : rien d'automatique possible,
//   l'argent du preteur est chez Muti -> alerte dans les logs, a traiter a la main.
async function handleFailedPayout(payment: Payment, reason: string): Promise<void> {
  console.error(
    `[ALERTE] Versement ${payment.kind} #${payment.id} (pret #${payment.loan_id}, ${formatXOF(payment.amount)}) en echec : ${reason}`
  );
  if (payment.kind !== "disbursement") return;
  const funding = getSucceededPayment(payment.loan_id, "funding");
  if (!funding || !cancelActiveLoan(payment.loan_id)) return;
  notify(
    payment.user_id,
    "Versement impossible",
    "Nous n'avons pas pu vous envoyer les fonds sur Wave. Verifiez votre numero de telephone ; la demande a ete annulee.",
    { loanId: payment.loan_id, type: "disbursement_failed" }
  );
  try {
    await refundPayment(funding, "Le versement a l'emprunteur a echoue : le pret est annule.");
  } catch (err) {
    console.error(`[ALERTE] Remboursement du preteur impossible pour le paiement #${funding.id} :`, err);
  }
}

// ------------------------------------------------------------ Tache de fond

// Passe de reconciliation : reverifie tout ce qui est en attente, et reprend les
// consequences metier restees a moitie faites (ex. serveur redemarre en cours).
export async function reconcilePayments(): Promise<void> {
  for (const p of listPendingPayments()) {
    try {
      await refreshPayment(p.id);
    } catch (err) {
      console.error(`Echec de la reconciliation du paiement #${p.id} :`, err);
    }
  }
  for (const p of listUnappliedSucceededIncoming()) {
    try {
      await refreshPayment(p.id);
    } catch (err) {
      console.error(`Echec de l'application du paiement #${p.id} :`, err);
    }
  }
}
