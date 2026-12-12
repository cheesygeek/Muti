import { Router } from "express";
import multer from "multer";
import { mobileAuth, requireRegisteredUser } from "../middleware/mobileAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { bindAuthTokenToUser } from "../db/queries/authTokens.js";
import { createUser, getUserByPhone, getUserById, type Role } from "../db/queries/users.js";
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
mobileApiRouter.use(mobileAuth);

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

// ---------------------------------------------------------------- Inscription

mobileApiRouter.post(
  "/register",
  upload.fields([
    { name: "idDocument", maxCount: 1 },
    { name: "contractDocument", maxCount: 1 },
  ]),
  (req, res) => {
    const phone = req.mobileAuth!.phoneNumber;
    if (getUserByPhone(phone)) {
      res.status(409).json({ error: "Ce numero est deja inscrit." });
      return;
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const role: Role | null =
      req.body?.role === "lender" ? "lender" : req.body?.role === "borrower" ? "borrower" : null;
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const idFile = extractFile(files, "idDocument");
    const contractFile = extractFile(files, "contractDocument");

    if (!role) {
      res.status(400).json({ error: "Merci de choisir un profil : emprunteur ou preteur." });
      return;
    }
    if (!name) {
      res.status(400).json({ error: "Le nom complet est requis." });
      return;
    }
    if (!idFile || !isAllowedContentType(idFile.mimetype)) {
      res.status(400).json({ error: "Piece d'identite manquante ou format non supporte (JPEG/PNG/PDF)." });
      return;
    }
    // Le contrat de travail n'est demande qu'aux emprunteurs.
    if (role === "borrower" && (!contractFile || !isAllowedContentType(contractFile.mimetype))) {
      res.status(400).json({ error: "Contrat de travail manquant ou format non supporte (JPEG/PNG/PDF)." });
      return;
    }

    const idMedia = saveMediaBuffer(idFile.buffer, idFile.mimetype);
    const contractMedia =
      role === "borrower" && contractFile ? saveMediaBuffer(contractFile.buffer, contractFile.mimetype) : null;

    const user = createUser({
      phone,
      name,
      role,
      kycIdMediaFilename: idMedia.filename,
      kycIdMediaContentType: idMedia.contentType,
      kycContractMediaFilename: contractMedia?.filename,
      kycContractMediaContentType: contractMedia?.contentType,
    });

    bindAuthTokenToUser(req.header("Authorization")!.split(" ")[1], user.id);

    res.json({ user });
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

mobileApiRouter.get("/me", requireRegisteredUser, (req, res) => {
  const user = getUserById(req.mobileAuth!.userId!);
  res.json({ user });
});

// Enregistre le jeton de notification push de l'appareil (app iOS/Android).
mobileApiRouter.post("/push-token", requireRegisteredUser, (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const platform = typeof req.body?.platform === "string" ? req.body.platform.slice(0, 20) : null;
  if (!/^Expo(nent)?PushToken\[.+\]$/.test(token)) {
    res.status(400).json({ error: "Jeton de notification invalide." });
    return;
  }
  savePushToken(req.mobileAuth!.userId!, token, platform);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- Emprunteur

mobileApiRouter.get("/loans", requireRegisteredUser, requireRole("borrower"), (req, res) => {
  const loans = getBorrowerLoans(req.mobileAuth!.userId!).map((loan) => ({
    ...loan,
    amount_due: getAmountDue(loan),
  }));
  res.json({ loans });
});

mobileApiRouter.post("/loans", requireRegisteredUser, requireRole("borrower"), (req, res) => {
  const amount = typeof req.body?.amount === "number" ? req.body.amount : NaN;
  try {
    const loan = createLoanRequest(req.mobileAuth!.userId!, amount);
    res.json({ loan });
  } catch (err) {
    if (err instanceof LoanAmountOutOfBoundsError || err instanceof BorrowingWindowClosedError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }
});

mobileApiRouter.post("/loans/:id/repay", requireRegisteredUser, requireRole("borrower"), (req, res) => {
  const loanId = parseInt(req.params.id, 10);
  const loan = getLoanById(loanId);
  if (!loan || loan.borrower_id !== req.mobileAuth!.userId) {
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
mobileApiRouter.get("/lender/requests", requireRegisteredUser, requireRole("lender"), (_req, res) => {
  const requests = listOpenLoanRequests().map((loan) => ({
    id: loan.id,
    amount: loan.amount,
    tenor_days: loan.tenor_days,
    requested_at: loan.requested_at,
    lender_return: splitInterest(loan.interest_amount ?? 0).lenderShare,
  }));
  res.json({ requests });
});

mobileApiRouter.post("/lender/requests/:id/fund", requireRegisteredUser, requireRole("lender"), (req, res) => {
  const loanId = parseInt(req.params.id, 10);
  if (!Number.isInteger(loanId)) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }
  try {
    const loan = fundLoan(loanId, req.mobileAuth!.userId!);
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

mobileApiRouter.get("/lender/fundings", requireRegisteredUser, requireRole("lender"), (req, res) => {
  const fundings = listFundingsForLender(req.mobileAuth!.userId!)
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
