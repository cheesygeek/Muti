import { db } from "../connection.js";

export type Role = "borrower" | "lender";
export type KycStatus = "pending" | "submitted" | "verified" | "rejected";

export interface User {
  id: number;
  phone_number: string;
  email: string | null;
  /** Ne jamais renvoyer au client : passer par publicUser(). */
  password_hash: string | null;
  first_name: string | null;
  last_name: string | null;
  email_verified_at: string | null;
  name: string | null;
  role: Role | null;
  kyc_status: KycStatus;
  kyc_proof_stub: string | null;
  /** @deprecated remplace par kyc_id_media_* / kyc_contract_media_*, conserve pour les inscriptions anterieures */
  kyc_media_filename: string | null;
  /** @deprecated voir kyc_media_filename */
  kyc_media_content_type: string | null;
  kyc_id_media_filename: string | null;
  kyc_id_media_content_type: string | null;
  kyc_contract_media_filename: string | null;
  kyc_contract_media_content_type: string | null;
  created_at: string;
}

export type PublicUser = Omit<User, "password_hash">;

// Retire le hash du mot de passe : a appliquer a tout utilisateur renvoye par l'API.
export function publicUser(user: User): PublicUser {
  const { password_hash: _omit, ...rest } = user;
  return rest;
}

export function getUserByPhone(phone: string): User | undefined {
  return db.prepare("SELECT * FROM users WHERE phone_number = ?").get(phone) as User | undefined;
}

export function getUserByEmail(email: string): User | undefined {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email) as User | undefined;
}

export function getUserById(id: number): User | undefined {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as User | undefined;
}

export function createUser(params: {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: Role;
}): User {
  const info = db
    .prepare(
      `INSERT INTO users (phone_number, email, password_hash, first_name, last_name, name, role, kyc_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      params.phone,
      params.email,
      params.passwordHash,
      params.firstName,
      params.lastName,
      `${params.firstName} ${params.lastName}`.trim(),
      params.role
    );
  return getUserById(info.lastInsertRowid as number)!;
}

// Enregistre les documents KYC. Le statut passe a "verified" des la reception
// des fichiers : aucune verification humaine du contenu (cf. README).
export function saveKycDocuments(
  userId: number,
  docs: { idFilename: string; idContentType: string; contractFilename?: string; contractContentType?: string }
): User {
  db.prepare(
    `UPDATE users SET kyc_status = 'verified',
       kyc_id_media_filename = ?, kyc_id_media_content_type = ?,
       kyc_contract_media_filename = ?, kyc_contract_media_content_type = ?
     WHERE id = ?`
  ).run(docs.idFilename, docs.idContentType, docs.contractFilename ?? null, docs.contractContentType ?? null, userId);
  return getUserById(userId)!;
}

export function markEmailVerified(userId: number): void {
  db.prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?").run(userId);
}

export function updatePasswordHash(userId: number, passwordHash: string): void {
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(passwordHash, userId);
}

export function listUsers(): User[] {
  return db.prepare("SELECT * FROM users ORDER BY created_at DESC").all() as User[];
}
