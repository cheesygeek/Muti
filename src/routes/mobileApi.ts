import { Router } from "express";
import multer from "multer";
import { requireAuth, requireKyc } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";
import { publicUser, saveKycDocuments } from "../db/queries/users.js";
import { savePushToken } from "../db/queries/pushTokens.js";
import { isAllowedContentType, saveMediaBuffer, MAX_MEDIA_BYTES } from "../storage/kycStorage.js";
import {
  createLoanRequest,
  getBorrowerLoans,
  isBorrowingWindowOpen,
  LoanAmountOutOfBoundsError,
  BorrowingWindowClosedError,
} from "../services/loanService.js";
import { BORROWING_WINDOW_OPEN_DAY, BORROWING_WINDOW_CLOSE_DAY } from "../config/loanRules.js";
import { getAmountDue, LoanNotRepayableError } from "../services/repaymentService.js";
import { LoanNotFundableError } from "../services/fundingService.js";
import {
  cancelPayment,
  PaymentUnavailableError,
  refreshPayment,
  startFundingPayment,
  startRepaymentPayment,
} from "../services/paymentService.js";
import { getPaymentById, listPendingForUser, type Payment } from "../db/queries/payments.js";
import { WAVE_MODE } from "../config/wave.js";
import { getLoanById, listOpenLoanRequests } from "../db/queries/loans.js";
import { getFundingByLoanId, listFundingsForLender } from "../db/queries/fundings.js";
import { splitInterest } from "../config/interestModel.js";
import { formatXOF } from "../lib/format.js";

export const mobileApiRouter = Router();
mobileApiRouter.use(requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MEDIA_BYTES } });

function extractFile(
  files: Record<string, Express.Multer.File[]> | undefined,
  field: string
): Express.Multer.File | undefined {
  return files?.[field]?.[0];
}

// Forme d'un paiement exposee a l'app. checkout_url : page Wave a ouvrir pour payer
// (paiements entrants encore ouverts uniquement).
function publicPayment(p: Payment) {
  return {
    id: p.id,
    kind: p.kind,
    direction: p.direction,
    loan_id: p.loan_id,
    amount: p.amount,
    status: p.status,
    checkout_url: p.direction === "in" && p.status === "pending" ? p.checkout_url : null,
    error: p.status === "failed" ? p.error : null,
  };
}

// ------------------------------------------------------------ Documents d'identite (KYC)

// Etape qui suit la creation du compte : piece d'identite pour tous, contrat de
// travail en plus pour les emprunteurs.
mobileApiRouter.post(
  "/kyc",
  upload.fields([
    { name: "idDocument", maxCount: 1 },
    { name: "contractDocument", maxCount: 1 },
  ]),
  (req, res) => {
    const user = req.auth!.user;
    if (user.kyc_status === "verified") {
      res.status(409).json({ error: "Vos documents ont deja ete envoyes." });
      return;
    }
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const idFile = extractFile(files, "idDocument");
    const contractFile = extractFile(files, "contractDocument");

    if (!idFile || !isAllowedContentType(idFile.mimetype)) {
      res.status(400).json({ error: "Piece d'identite manquante ou format non supporte (JPEG/PNG/PDF)." });
      return;
    }
    // Le contrat de travail n'est demande qu'aux emprunteurs.
    if (user.role === "borrower" && (!contractFile || !isAllowedContentType(contractFile.mimetype))) {
      res.status(400).json({ error: "Contrat de travail manquant ou format non supporte (JPEG/PNG/PDF)." });
      return;
    }

    const idMedia = saveMediaBuffer(idFile.buffer, idFile.mimetype);
    const contractMedia =
      user.role === "borrower" && contractFile ? saveMediaBuffer(contractFile.buffer, contractFile.mimetype) : null;

    const updated = saveKycDocuments(user.id, {
      idFilename: idMedia.filename,
      idContentType: idMedia.contentType,
      contractFilename: contractMedia?.filename,
      contractContentType: contractMedia?.contentType,
    });
    res.json({ user: publicUser(updated) });
  }
);

// ------------------------------------------------------------------- Commun

mobileApiRouter.get("/loan-window", (_req, res) => {
  res.json({
    open: isBorrowingWindowOpen(),
    openDay: BORROWING_WINDOW_OPEN_DAY,
    closeDay: BORROWING_WINDOW_CLOSE_DAY,
  });
});

mobileApiRouter.get("/me", (req, res) => {
  res.json({ user: publicUser(req.auth!.user) });
});

// Enregistre le jeton de notification push de l'appareil (app iOS/Android).
mobileApiRouter.post("/push-token", (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const platform = typeof req.body?.platform === "string" ? req.body.platform.slice(0, 20) : null;
  if (!/^Expo(nent)?PushToken\[.+\]$/.test(token)) {
    res.status(400).json({ error: "Jeton de notification invalide." });
    return;
  }
  savePushToken(req.auth!.userId, token, platform);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- Emprunteur

mobileApiRouter.get("/loans", requireRole("borrower"), (req, res) => {
  const loans = getBorrowerLoans(req.auth!.userId).map((loan) => ({
    ...loan,
    amount_due: getAmountDue(loan),
  }));
  res.json({ loans });
});

mobileApiRouter.post("/loans", requireRole("borrower"), requireKyc, (req, res) => {
  const amount = typeof req.body?.amount === "number" ? req.body.amount : NaN;
  try {
    const loan = createLoanRequest(req.auth!.userId, amount);
    res.json({ loan });
  } catch (err) {
    if (err instanceof LoanAmountOutOfBoundsError || err instanceof BorrowingWindowClosedError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }
});

// Le remboursement passe par Wave : on renvoie l'adresse de la page de paiement ;
// le pret n'est solde qu'une fois le paiement confirme.
mobileApiRouter.post("/loans/:id/repay", requireRole("borrower"), async (req, res) => {
  const loanId = parseInt(req.params.id, 10);
  const loan = getLoanById(loanId);
  if (!loan || loan.borrower_id !== req.auth!.userId) {
    res.status(404).json({ error: "Pret introuvable." });
    return;
  }
  try {
    const payment = await startRepaymentPayment(loanId, req.auth!.userId);
    res.json({ payment: publicPayment(payment), mode: WAVE_MODE });
  } catch (err) {
    if (err instanceof LoanNotRepayableError) {
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof PaymentUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    throw err;
  }
});

// ------------------------------------------------------------------- Preteur

// Demandes en attente de financement. L'identite de l'emprunteur n'est pas
// exposee au preteur.
mobileApiRouter.get("/lender/requests", requireRole("lender"), (_req, res) => {
  const requests = listOpenLoanRequests().map((loan) => ({
    id: loan.id,
    amount: loan.amount,
    tenor_days: loan.tenor_days,
    requested_at: loan.requested_at,
    lender_return: splitInterest(loan.interest_amount ?? 0).lenderShare,
  }));
  res.json({ requests });
});

// Le financement passe par Wave : on renvoie l'adresse de la page de paiement ;
// le pret n'est finance (et l'emprunteur verse) qu'une fois le paiement confirme.
mobileApiRouter.post("/lender/requests/:id/fund", requireRole("lender"), requireKyc, async (req, res) => {
  const loanId = parseInt(req.params.id, 10);
  if (!Number.isInteger(loanId)) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }
  try {
    const payment = await startFundingPayment(loanId, req.auth!.userId);
    res.json({ payment: publicPayment(payment), mode: WAVE_MODE });
  } catch (err) {
    if (err instanceof LoanNotFundableError) {
      res.status(409).json({ error: err.message });
      return;
    }
    if (err instanceof PaymentUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    throw err;
  }
});

mobileApiRouter.get("/lender/fundings", requireRole("lender"), (req, res) => {
  const fundings = listFundingsForLender(req.auth!.userId)
    .map((f) => {
      const loan = getLoanById(f.loan_id);
      if (!loan) return null;
      return {
        id: f.id,
        loan_id: loan.id,
        amount: f.amount,
        status: loan.status,
        funded_at: f.funded_at,
        due_at: loan.due_at,
        repaid_at: loan.repaid_at,
        expected_return: f.amount + splitInterest(loan.interest_amount ?? 0).lenderShare,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);
  res.json({ fundings });
});

// ------------------------------------------------------------------ Paiements

// Paiements de l'utilisateur encore en cours (a payer, en confirmation, ou
// versement en route). Interroge Wave avant de repondre : l'app l'appelle
// quand l'utilisateur revient de la page de paiement.
mobileApiRouter.get("/payments/pending", async (req, res) => {
  const pending = listPendingForUser(req.auth!.userId);
  const refreshed: Payment[] = [];
  for (const p of pending) {
    try {
      refreshed.push(await refreshPayment(p.id));
    } catch (err) {
      console.error(`Echec de la verification du paiement #${p.id} :`, err);
      refreshed.push(p);
    }
  }
  res.json({ payments: refreshed.filter((p) => p.status === "pending").map(publicPayment), mode: WAVE_MODE });
});

// Abandon d'un paiement non finalise (libere la demande pour les autres preteurs).
mobileApiRouter.post("/payments/:id/cancel", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const payment = Number.isInteger(id) ? getPaymentById(id) : undefined;
  if (!payment || payment.user_id !== req.auth!.userId || payment.direction !== "in") {
    res.status(404).json({ error: "Paiement introuvable." });
    return;
  }
  const updated = await cancelPayment(id, req.auth!.userId);
  res.json({ payment: publicPayment(updated), mode: WAVE_MODE });
});
