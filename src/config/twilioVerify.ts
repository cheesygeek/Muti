// Service Twilio Verify utilise pour l'authentification par OTP SMS de
// l'app mobile. A creer dans la Console Twilio (Verify > Services) —
// utilise pour la connexion par code SMS (site web et apps).

export const TWILIO_VERIFY_SERVICE_SID = process.env.TWILIO_VERIFY_SERVICE_SID ?? "";
