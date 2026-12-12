// Identifiants Twilio, utilises pour l'envoi des codes de connexion (Verify)
// et des SMS de rappel d'echeance.

export const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID ?? "";
export const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN ?? "";

// Expediteur des SMS de rappel : un numero Twilio (E.164) OU un Messaging
// Service. Sans l'un des deux, les rappels SMS sont simplement desactives
// (les notifications push et l'alerte dans l'app continuent de fonctionner).
export const TWILIO_SMS_FROM = process.env.TWILIO_SMS_FROM ?? "";
export const TWILIO_MESSAGING_SERVICE_SID = process.env.TWILIO_MESSAGING_SERVICE_SID ?? "";

// Adresse publique du site, utilisee dans les SMS de rappel.
export const APP_URL = process.env.APP_URL ?? "https://www.muti-pay.com";
