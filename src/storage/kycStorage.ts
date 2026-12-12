import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Vit a cote du fichier SQLite par defaut, donc sur le meme volume persistant
// sans variable d'env supplementaire a configurer sur Railway.
const dbPath = process.env.DB_PATH ?? "./data/muti.db";
export const KYC_UPLOAD_DIR = process.env.KYC_UPLOAD_DIR ?? join(dirname(dbPath), "kyc-uploads");
mkdirSync(KYC_UPLOAD_DIR, { recursive: true });

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 Mo

const EXTENSION_BY_CONTENT_TYPE: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export function isAllowedContentType(contentType: string): boolean {
  return contentType in EXTENSION_BY_CONTENT_TYPE;
}

export interface StoredMedia {
  filename: string;
  contentType: string;
}

function generateFilename(contentType: string): string {
  const ext = EXTENSION_BY_CONTENT_TYPE[contentType] ?? "";
  return `${Date.now()}-${randomBytes(8).toString("hex")}${ext}`;
}

// Le nom de fichier est toujours genere ici, jamais derive d'une entree
// utilisateur (nom original, chemin...) : aucune traversee de repertoire possible.
export function saveMediaBuffer(buffer: Buffer, contentType: string): StoredMedia {
  const filename = generateFilename(contentType);
  writeFileSync(join(KYC_UPLOAD_DIR, filename), buffer);
  return { filename, contentType };
}
