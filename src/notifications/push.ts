import { deletePushToken, listPushTokens } from "../db/queries/pushTokens.js";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

interface ExpoTicket {
  status: "ok" | "error";
  message?: string;
  details?: { error?: string };
}

// Envoie une notification push a tous les appareils d'un utilisateur via le
// service Expo. Renvoie true si au moins un appareil a accepte la notification.
// Les jetons devenus invalides (app desinstallee) sont supprimes.
export async function sendPushToUser(
  userId: number,
  title: string,
  body: string,
  data: Record<string, unknown> = {}
): Promise<boolean> {
  const tokens = listPushTokens(userId);
  if (tokens.length === 0) return false;

  const messages = tokens.map((to) => ({ to, title, body, data, sound: "default" }));
  let response: globalThis.Response;
  try {
    response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages),
    });
  } catch (err) {
    console.error("Echec de l'appel au service Expo Push :", err);
    return false;
  }
  if (!response.ok) {
    console.error(`Expo Push a repondu ${response.status}`);
    return false;
  }

  const payload = (await response.json()) as { data?: ExpoTicket[] };
  let delivered = false;
  (payload.data ?? []).forEach((ticket, i) => {
    if (ticket.status === "ok") {
      delivered = true;
    } else if (ticket.details?.error === "DeviceNotRegistered") {
      deletePushToken(tokens[i]);
    }
  });
  return delivered;
}
