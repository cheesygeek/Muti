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
import { repayLoan, getAmountDue, LoanNotRepayableError } from "../services/repaymentService.js";
import { fundLoan, LoanNotFundableError } from "../services/fundingService.js";
import { getLoanById, listOpenLoanRequests } from "../db/queries/loans.js";
import { getFundingByLoanId, listFundingsForLender } from "../db/queries/fundings.js";
import { splitInterest } from "../config/interestModel.js";
import { sendPushToUser } from "../notifications/push.js";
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

// Les notifications sont un "plus" : une erreur d'envoi ne doit jamais faire
// echouer l'action de l'utilisateur.
function notify(userId: number, title: string, body: string, data: Record<string, unknown>): void {
  sendPushToUser(userId, title, body, data).catch((err) =>
    console.error("Echec de l'envoi de la notification :", err)
  );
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

mobileApiRouter.post("/loans/:id/repay", requireRole("borrower"), (req, res) => {
  const loanId = parseInt(req.params.id, 10);
  const loan = getLoanById(loanId);
  if (!loan || loan.borrower_id !== req.auth!.userId) {
    res.status(404).json({ error: "Pret introuvable." });
    return;
  }
  try {
    const repaid = repayLoan(loanId);
    const funding = getFundingByLoanId(loanId);
    if (funding) {
      const { lenderShare } = splitInterest(repaid.interest_amount ?? 0);
      notify(
        funding.lender_id,
        "Pret rembourse",
        `Le pret #${repaid.id} a ete rembourse. Vous recevez ${formatXOF(repaid.amount + lenderShare)}.`,
        { loanId: repaid.id, type: "loan_repaid" }
      );
    }
    res.json({ loan: repaid });
  } catch (err) {
    if (err instanceof LoanNotRepayableError) {
      res.status(400).json({ error: err.message });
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

mobileApiRouter.post("/lender/requests/:id/fund", requireRole("lender"), requireKyc, (req, res) => {
  const loanId = parseInt(req.params.id, 10);
  if (!Number.isInteger(loanId)) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }
  try {
    const loan = fundLoan(loanId, req.auth!.userId);
    notify(
      loan.borrower_id,
      "Pret finance",
      `Votre demande de ${formatXOF(loan.amount)} a ete financee. Echeance : ${loan.due_at?.slice(0, 10)}.`,
      { loanId: loan.id, type: "loan_funded" }
    );
    res.json({ loan });
  } catch (err) {
    if (err instanceof LoanNotFundableError) {
      res.status(409).json({ error: err.message });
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
