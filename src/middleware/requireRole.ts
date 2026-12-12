import type { Request, Response, NextFunction } from "express";
import type { Role } from "../db/queries/users.js";

// A utiliser apres requireAuth : reserve la route a un role (emprunteur ou preteur).
export function requireRole(role: Role) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.auth?.user.role !== role) {
      res.status(403).json({
        error: role === "lender" ? "Reserve aux preteurs." : "Reserve aux emprunteurs.",
      });
      return;
    }
    next();
  };
}
