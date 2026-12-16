import { Router, type Response } from "express";
import { resolve } from "node:path";
import { listUsers, getUserById, publicUser, type User } from "../db/queries/users.js";
import { getSucceededPayment, listRecentPayments, type Payment } from "../db/queries/payments.js";
import { WAVE_MODE } from "../config/wave.js";
import { listAllLoans, getLoanById } from "../db/queries/loans.js";
import { getFundingByLoanId } from "../db/queries/fundings.js";
import { sumFeesCollected, sumPlatformRevenue, sumReserveFund } from "../db/queries/ledger.js";
import { KYC_UPLOAD_DIR } from "../storage/kycStorage.js";

export const adminRouter = Router();

function displayName(user: User | undefined): string | null {
  if (!user) return null;
  return user.name || [user.first_name, user.last_name].filter(Boolean).join(" ") || null;
}

// Les dates SQLite sont en UTC, sans fuseau.
const minutesSince = (value: string): number => (Date.now() - new Date(`${value.replace(" ", "T")}Z`).getTime()) / 60_000;

// Ce qui demande une intervention a la main (de l'argent est concerne et rien
// d'automatique ne le reglera). null : rien a faire.
function paymentAttention(p: Payment): string | null {
  if (p.status === "failed") {
    if (p.kind === "lender_payout") return "Argent du preteur retenu par Muti : le lui envoyer a la main.";
    // Versement a l'emprunteur : normalement le preteur est rembourse tout seul.
    if (p.kind === "disbursement" && getSucceededPayment(p.loan_id, "funding")) {
      return "Le remboursement automatique du preteur n'a pas abouti : le rembourser a la main.";
    }
    if (p.direction === "in" && p.error?.startsWith("Montant inattendu")) return "Verifier ce paiement chez Wave.";
    return null;
  }
  if (p.direction === "in" && p.status === "succeeded" && !p.effects_applied_at && minutesSince(p.updated_at) > 5) {
    return "Paiement recu mais non applique : voir les journaux du serveur.";
  }
  if (p.direction === "out" && p.status === "pending" && minutesSince(p.created_at) > 30) {
    return "Versement toujours en attente : verifier chez Wave.";
  }
  return null;
}

adminRouter.get("/overview", (_req, res) => {
  const users = listUsers();
  const usersById = new Map(users.map((u) => [u.id, u]));

  const loans = listAllLoans().map((loan) => {
    const borrower = usersById.get(loan.borrower_id);
    const funding = getFundingByLoanId(loan.id);
    const lender = funding ? usersById.get(funding.lender_id) : undefined;
    return {
      ...loan,
      borrower_name: displayName(borrower),
      lender_name: displayName(lender),
    };
  });

  // Les paiements a traiter d'abord, puis les plus recents.
  const payments = listRecentPayments(200)
    .map((payment) => {
      const person = usersById.get(payment.user_id);
      return {
        id: payment.id,
        kind: payment.kind,
        loan_id: payment.loan_id,
        amount: payment.amount,
        status: payment.status,
        error: payment.error,
        wave_id: payment.wave_id,
        created_at: payment.created_at,
        person_name: displayName(person),
        person_phone: person?.phone_number ?? null,
        attention: paymentAttention(payment),
      };
    })
    .sort((a, b) => Number(Boolean(b.attention)) - Number(Boolean(a.attention)));

  const summary = {
    payments_to_handle: payments.filter((p) => p.attention).length,
    total_borrowers: users.filter((u) => u.role === "borrower").length,
    total_lenders: users.filter((u) => u.role === "lender").length,
    active_loans: loans.filter((l) => l.status === "active").length,
    late_loans: loans.filter((l) => l.status === "late").length,
    total_fees_collected: sumFeesCollected(),
    total_platform_revenue: sumPlatformRevenue(),
    total_reserve_fund: sumReserveFund(),
  };

  res.json({ users: users.map(publicUser), loans, payments, payments_mode: WAVE_MODE, summary });
});

// Le nom de fichier vient toujours de la base (genere par kycStorage a la
// reception), jamais du client - pas de risque de traversee de repertoire.
function sendUserMedia(res: Response, filename: string | null) {
  if (!filename) {
    res.status(404).send("Aucun document disponible.");
    return;
  }
  res.sendFile(resolve(KYC_UPLOAD_DIR, filename));
}

// Ancien format (une seule piece justificative, avant la separation ID/contrat).
adminRouter.get("/kyc/:userId", (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const user = Number.isInteger(userId) ? getUserById(userId) : undefined;
  sendUserMedia(res, user?.kyc_media_filename ?? null);
});

adminRouter.get("/kyc/:userId/id", (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const user = Number.isInteger(userId) ? getUserById(userId) : undefined;
  sendUserMedia(res, user?.kyc_id_media_filename ?? null);
});

adminRouter.get("/kyc/:userId/contract", (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const user = Number.isInteger(userId) ? getUserById(userId) : undefined;
  sendUserMedia(res, user?.kyc_contract_media_filename ?? null);
});
