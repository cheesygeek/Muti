import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { db } from "../db/connection.js";
import { JWT_SECRET } from "../config/jwtSecret.js";

const ACCESS_TTL_SECONDS = 2 * 60 * 60; // 2 h : fenetre courte en cas de vol
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours
const ONE_TIME_TTL_MS = { email_verifications: 24 * 60 * 60 * 1000, password_resets: 60 * 60 * 1000 } as const;

export type OneTimeKind = keyof typeof ONE_TIME_TTL_MS;

// Les jetons bruts ne sont jamais stockes : seul leur hash SHA-256 l'est.
const hash = (raw: string): string => createHash("sha256").update(raw).digest("hex");
const generateRaw = (): string => randomBytes(32).toString("hex");

// ---------------------------------------------------------------- Acces (JWT)

export function signAccessToken(userId: number): { token: string; expiresAt: number } {
  const token = jwt.sign({ sub: String(userId) }, JWT_SECRET, { expiresIn: ACCESS_TTL_SECONDS, algorithm: "HS256" });
  return { token, expiresAt: Date.now() + ACCESS_TTL_SECONDS * 1000 };
}

export function verifyAccessToken(token: string): number | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    const id = typeof payload === "object" ? parseInt(String(payload.sub), 10) : NaN;
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------- Rafraichissement (rotation)

export function createRefreshToken(userId: number, userAgent?: string): string {
  const raw = generateRaw();
  db.prepare(
    `INSERT INTO refresh_tokens (token_hash, user_id, expires_at, user_agent) VALUES (?, ?, ?, ?)`
  ).run(hash(raw), userId, new Date(Date.now() + REFRESH_TTL_MS).toISOString(), userAgent ?? null);
  return raw;
}

interface RefreshRow {
  token_hash: string;
  user_id: number;
  expires_at: string;
  revoked_at: string | null;
  user_agent: string | null;
}

// Echange un jeton de rafraichissement contre un nouveau (l'ancien est revoque).
// Un jeton deja revoque qu'on represente signale un vol probable : tous les
// jetons de l'utilisateur sont alors revoques.
export function rotateRefreshToken(raw: string, userAgent?: string): { userId: number; newRefresh: string } | null {
  return db.transaction(() => {
    const row = db.prepare("SELECT * FROM refresh_tokens WHERE token_hash = ?").get(hash(raw)) as RefreshRow | undefined;
    if (!row) return null;
    if (row.revoked_at) {
      revokeAllForUser(row.user_id);
      return null;
    }
    if (new Date(row.expires_at).getTime() < Date.now()) return null;

    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?").run(new Date().toISOString(), row.token_hash);
    return { userId: row.user_id, newRefresh: createRefreshToken(row.user_id, userAgent ?? row.user_agent ?? undefined) };
  })();
}

export function revokeRefreshToken(raw: string): void {
  db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL").run(
    new Date().toISOString(),
    hash(raw)
  );
}

export function revokeAllForUser(userId: number): void {
  db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
    new Date().toISOString(),
    userId
  );
}

// ------------------------------- Jetons a usage unique (e-mail, mot de passe)

export function createOneTimeToken(kind: OneTimeKind, userId: number): string {
  const raw = generateRaw();
  db.prepare(`INSERT INTO ${kind} (token_hash, user_id, expires_at) VALUES (?, ?, ?)`).run(
    hash(raw),
    userId,
    new Date(Date.now() + ONE_TIME_TTL_MS[kind]).toISOString()
  );
  return raw;
}

// Atomique : un jeton ne peut etre consomme qu'une fois, meme en cas de
// requetes simultanees. Renvoie l'utilisateur concerne, ou null.
export function consumeOneTimeToken(kind: OneTimeKind, raw: string): number | null {
  const now = new Date().toISOString();
  const row = db
    .prepare(
      `UPDATE ${kind} SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING user_id`
    )
    .get(now, hash(raw), now) as { user_id: number } | undefined;
  return row?.user_id ?? null;
}
