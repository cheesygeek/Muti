import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Secret de signature des jetons d'acces. En production, definir JWT_SECRET
// (Railway). A defaut, un secret aleatoire est genere une fois et conserve a
// cote de la base SQLite (donc sur le volume persistant) : les sessions
// survivent aux redeploiements sans configuration supplementaire.
function loadSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) {
    return process.env.JWT_SECRET;
  }
  const dbPath = process.env.DB_PATH ?? "./data/muti.db";
  const file = join(dirname(dbPath), "jwt-secret");
  if (existsSync(file)) return readFileSync(file, "utf-8").trim();
  const secret = randomBytes(48).toString("hex");
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export const JWT_SECRET = loadSecret();
