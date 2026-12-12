import { db } from "../connection.js";

export function savePushToken(userId: number, token: string, platform: string | null): void {
  db.prepare(
    `INSERT INTO push_tokens (token, user_id, platform) VALUES (?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id, platform = excluded.platform`
  ).run(token, userId, platform);
}

export function listPushTokens(userId: number): string[] {
  const rows = db.prepare("SELECT token FROM push_tokens WHERE user_id = ?").all(userId) as Array<{
    token: string;
  }>;
  return rows.map((r) => r.token);
}

export function deletePushToken(token: string): void {
  db.prepare("DELETE FROM push_tokens WHERE token = ?").run(token);
}
