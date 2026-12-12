// Envoi d'e-mails via Resend (https://resend.com). Sans RESEND_API_KEY, les
// e-mails ne partent pas : leur contenu est ecrit dans les logs du serveur
// (pratique en local, a ne pas laisser ainsi en production).
export const RESEND_API_KEY = process.env.RESEND_API_KEY ?? "";
export const EMAIL_FROM = process.env.EMAIL_FROM ?? "Muti <noreply@muti-pay.com>";
// Adresse publique du site, utilisee dans les liens des e-mails.
export const WEB_URL = (process.env.WEB_URL ?? "https://www.muti-pay.com").replace(/\/$/, "");
