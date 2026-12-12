import type { Request, Response, NextFunction } from "express";
import { getUserById, type Role } from "../db/queries/users.js";

// A utiliser apres mobileAuth + requireRegisteredUser : reserve la route a
// un role (emprunteur ou preteur).
export function requireRole(role: Role) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.mobileAuth?.userId ? getUserById(req.mobileAuth.userId) : undefined;
    if (!user || user.role !== role) {
      res.status(403).json({
        error: role === "lender" ? "Reserve aux preteurs." : "Reserve aux emprunteurs.",
      });
      return;
    }
    next();
  };
}
