import { Router, type Request, type Response, type NextFunction, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import {
  createUser,
  getUserByEmail,
  getUserById,
  getUserByPhone,
  markEmailVerified,
  publicUser,
  updatePasswordHash,
  type Role,
  type User,
} from "../db/queries/users.js";
import {
  consumeOneTimeToken,
  createOneTimeToken,
  createRefreshToken,
  revokeAllForUser,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
} from "../auth/tokens.js";
import { requireAuth } from "../middleware/auth.js";
import { sendEmail } from "../notifications/email.js";
import { passwordChangedTemplate, resetPasswordTemplate, verifyEmailTemplate } from "../notifications/emailTemplates.js";
import { WEB_URL } from "../config/email.js";
import { isValidE164, normalizePhone } from "../lib/phone.js";

export const authRouter = Router();

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 72; // limite de bcrypt
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Limites strictes en production (anti brute-force / anti-spam), assouplies en
// developpement pour ne pas se bloquer pendant les tests.
const IS_PROD = process.env.NODE_ENV === "production";
const FIFTEEN_MIN = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const limit = (windowMs: number, prod: number, dev: number) =>
  rateLimit({
    windowMs,
    limit: IS_PROD ? prod : dev,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Trop de tentatives. Réessayez plus tard." },
  });

const asyncHandler =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const str = (value: unknown): string => (typeof value === "string" ? value : "");

function passwordError(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Le mot de passe doit faire au moins ${MIN_PASSWORD} caracteres.`;
  if (password.length > MAX_PASSWORD) return `Le mot de passe ne peut pas depasser ${MAX_PASSWORD} caracteres.`;
  return null;
}

// Hash factice pour egaliser le temps de reponse quand l'e-mail n'existe pas.
const DUMMY_HASH = bcrypt.hashSync("muti-dummy-password", BCRYPT_ROUNDS);

function buildSession(user: User, userAgent?: string) {
  const { token, expiresAt } = signAccessToken(user.id);
  return {
    accessToken: token,
    refreshToken: createRefreshToken(user.id, userAgent),
    accessTokenExpiresAt: expiresAt,
    user: publicUser(user),
  };
}

function sendInBackground(label: string, promise: Promise<void>): void {
  promise.catch((err) => console.error(`Echec de l'envoi de l'e-mail (${label}) :`, err));
}

async function sendVerification(user: User): Promise<void> {
  const raw = createOneTimeToken("email_verifications", user.id);
  const url = `${WEB_URL}/app/verify-email?token=${encodeURIComponent(raw)}`;
  await sendEmail({ to: user.email!, ...verifyEmailTemplate(user.first_name ?? "", url) });
}

// ---------------------------------------------------------------- Inscription

authRouter.post(
  "/register",
  limit(FIFTEEN_MIN, 5, 50),
  asyncHandler(async (req, res) => {
    const email = str(req.body?.email).trim().toLowerCase();
    const password = str(req.body?.password);
    const firstName = str(req.body?.firstName).trim();
    const lastName = str(req.body?.lastName).trim();
    const phone = normalizePhone(str(req.body?.phone));
    const role: Role | null = req.body?.role === "lender" ? "lender" : req.body?.role === "borrower" ? "borrower" : null;

    if (!EMAIL_RE.test(email) || email.length > 254) {
      res.status(400).json({ error: "Adresse e-mail invalide." });
      return;
    }
    const pwdError = passwordError(password);
    if (pwdError) {
      res.status(400).json({ error: pwdError });
      return;
    }
    if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100) {
      res.status(400).json({ error: "Prénom et nom requis." });
      return;
    }
    if (!isValidE164(phone)) {
      res.status(400).json({ error: "Numéro de téléphone invalide. Exemple : +225 07 00 00 00 01." });
      return;
    }
    if (!role) {
      res.status(400).json({ error: "Merci de choisir un profil : emprunteur ou prêteur." });
      return;
    }
    if (getUserByEmail(email)) {
      res.status(409).json({ error: "Cette adresse e-mail est déjà utilisée." });
      return;
    }
    if (getUserByPhone(phone)) {
      res.status(409).json({ error: "Ce numéro de téléphone est déjà utilisé." });
      return;
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    let user: User;
    try {
      user = createUser({ email, passwordHash, firstName, lastName, phone, role });
    } catch (err) {
      // Inscription simultanee avec la meme adresse : la contrainte d'unicite tranche.
      if ((err as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
        res.status(409).json({ error: "Cette adresse e-mail ou ce numéro est déjà utilisé." });
        return;
      }
      throw err;
    }

    sendInBackground("verification", sendVerification(user));
    res.status(201).json(buildSession(user, req.header("user-agent")));
  })
);

// ------------------------------------------------------------------ Connexion

authRouter.post(
  "/login",
  limit(FIFTEEN_MIN, 5, 50),
  asyncHandler(async (req, res) => {
    const email = str(req.body?.email).trim().toLowerCase();
    const password = str(req.body?.password);
    const user = email ? getUserByEmail(email) : undefined;

    const valid = await bcrypt.compare(password.slice(0, MAX_PASSWORD), user?.password_hash ?? DUMMY_HASH);
    if (!user || !user.password_hash || !valid) {
      res.status(401).json({ error: "Identifiants invalides." });
      return;
    }
    res.json(buildSession(user, req.header("user-agent")));
  })
);

authRouter.post(
  "/refresh",
  limit(FIFTEEN_MIN, 30, 200),
  asyncHandler(async (req, res) => {
    const rotated = rotateRefreshToken(str(req.body?.refreshToken), req.header("user-agent"));
    const user = rotated ? getUserById(rotated.userId) : undefined;
    if (!rotated || !user) {
      res.status(401).json({ error: "Session expirée. Reconnectez-vous." });
      return;
    }
    const { token, expiresAt } = signAccessToken(user.id);
    res.json({ accessToken: token, refreshToken: rotated.newRefresh, accessTokenExpiresAt: expiresAt, user: publicUser(user) });
  })
);

authRouter.post("/logout", (req, res) => {
  const refreshToken = str(req.body?.refreshToken);
  if (refreshToken) revokeRefreshToken(refreshToken);
  res.status(204).end();
});

// ------------------------------------------------------------- Verification e-mail

authRouter.post(
  "/verify-email",
  limit(FIFTEEN_MIN, 10, 50),
  asyncHandler(async (req, res) => {
    const userId = consumeOneTimeToken("email_verifications", str(req.body?.token));
    if (!userId) {
      res.status(401).json({ error: "Lien de vérification invalide ou expiré." });
      return;
    }
    markEmailVerified(userId);
    res.json({ user: publicUser(getUserById(userId)!) });
  })
);

authRouter.post(
  "/resend-verification",
  requireAuth,
  limit(ONE_HOUR, 3, 30),
  asyncHandler(async (req, res) => {
    const user = req.auth!.user;
    if (user.email_verified_at) {
      res.status(409).json({ error: "Adresse e-mail déjà vérifiée." });
      return;
    }
    if (!user.email) {
      res.status(400).json({ error: "Aucune adresse e-mail sur ce compte." });
      return;
    }
    await sendVerification(user);
    res.status(204).end();
  })
);

// ------------------------------------------------------------ Mot de passe oublie

// Toujours 204, que l'adresse existe ou non (on ne revele pas qui est inscrit).
authRouter.post(
  "/forgot-password",
  limit(ONE_HOUR, 3, 30),
  asyncHandler(async (req, res) => {
    const email = str(req.body?.email).trim().toLowerCase();
    const user = email ? getUserByEmail(email) : undefined;
    if (user?.password_hash) {
      const raw = createOneTimeToken("password_resets", user.id);
      const url = `${WEB_URL}/app/reset-password?token=${encodeURIComponent(raw)}`;
      try {
        await sendEmail({ to: user.email!, ...resetPasswordTemplate(user.first_name ?? "", url) });
      } catch (err) {
        console.error("Echec de l'envoi de l'e-mail de reinitialisation :", err);
      }
    }
    res.status(204).end();
  })
);

authRouter.post(
  "/reset-password",
  limit(ONE_HOUR, 5, 50),
  asyncHandler(async (req, res) => {
    const newPassword = str(req.body?.newPassword);
    const pwdError = passwordError(newPassword);
    if (pwdError) {
      res.status(400).json({ error: pwdError });
      return;
    }
    const userId = consumeOneTimeToken("password_resets", str(req.body?.token));
    const user = userId ? getUserById(userId) : undefined;
    if (!user) {
      res.status(401).json({ error: "Lien de réinitialisation invalide ou expiré." });
      return;
    }
    updatePasswordHash(user.id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
    revokeAllForUser(user.id); // deconnecte tous les appareils
    if (user.email) sendInBackground("mot de passe modifie", sendEmail({ to: user.email, ...passwordChangedTemplate(user.first_name ?? "") }));
    res.status(204).end();
  })
);

authRouter.post(
  "/change-password",
  requireAuth,
  limit(FIFTEEN_MIN, 5, 50),
  asyncHandler(async (req, res) => {
    const user = req.auth!.user;
    const currentPassword = str(req.body?.currentPassword);
    const newPassword = str(req.body?.newPassword);

    if (!user.password_hash || !(await bcrypt.compare(currentPassword.slice(0, MAX_PASSWORD), user.password_hash))) {
      res.status(401).json({ error: "Mot de passe actuel incorrect." });
      return;
    }
    const pwdError = passwordError(newPassword);
    if (pwdError) {
      res.status(400).json({ error: pwdError });
      return;
    }
    if (currentPassword === newPassword) {
      res.status(400).json({ error: "Le nouveau mot de passe doit être différent de l'actuel." });
      return;
    }
    updatePasswordHash(user.id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
    revokeAllForUser(user.id); // deconnecte les autres appareils
    if (user.email) sendInBackground("mot de passe modifie", sendEmail({ to: user.email, ...passwordChangedTemplate(user.first_name ?? "") }));
    res.json(buildSession(getUserById(user.id)!, req.header("user-agent")));
  })
);
