import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../auth/tokens.js";
import { getUserById, type User } from "../db/queries/users.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: { userId: number; user: User };
    }
  }
}

// Verifie le jeton d'acces Bearer (JWT) et charge l'utilisateur.
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const [scheme, token] = (req.header("Authorization") ?? "").split(" ");
  if (scheme !== "Bearer" || !token) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  const userId = verifyAccessToken(token);
  const user = userId ? getUserById(userId) : undefined;
  if (!user) {
    res.status(401).json({ error: "Session invalide ou expirée." });
    return;
  }
  req.auth = { userId: user.id, user };
  next();
}

// Les operations sur l'argent (demander ou financer un pret) exigent que les
// documents d'identite aient ete envoyes.
export function requireKyc(req: Request, res: Response, next: NextFunction): void {
  if (req.auth?.user.kyc_status !== "verified") {
    res.status(403).json({ error: "Ajoutez d'abord vos documents d'identité pour continuer.", code: "kyc_required" });
    return;
  }
  next();
}
