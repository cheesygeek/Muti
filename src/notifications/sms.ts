import twilio from "twilio";
import {
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  TWILIO_SMS_FROM,
  TWILIO_MESSAGING_SERVICE_SID,
} from "../config/twilio.js";

let client: ReturnType<typeof twilio> | null = null;

function getClient() {
  if (!client) client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  return client;
}

export function isSmsConfigured(): boolean {
  return Boolean(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && (TWILIO_SMS_FROM || TWILIO_MESSAGING_SERVICE_SID));
}

// Envoie un SMS. Leve une erreur si l'envoi echoue ; l'appelant verifie
// isSmsConfigured() avant pour distinguer "canal desactive" de "echec".
export async function sendSms(toPhone: string, body: string): Promise<void> {
  const params = TWILIO_MESSAGING_SERVICE_SID
    ? { messagingServiceSid: TWILIO_MESSAGING_SERVICE_SID }
    : { from: TWILIO_SMS_FROM };
  await getClient().messages.create({ ...params, to: toPhone, body });
}
