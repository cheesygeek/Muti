// Paiements Wave (https://docs.wave.com). Sans WAVE_API_KEY, Muti utilise un
// faux Wave integre ("mode test") : meme code, memes etapes, mais aucun argent
// ne bouge et la page de paiement est une simulation servie par Muti. Des que
// WAVE_API_KEY est definie (cle du Wave Business Portal), le vrai Wave est utilise.
export const WAVE_API_KEY = process.env.WAVE_API_KEY ?? "";
export const WAVE_API_BASE_URL = (process.env.WAVE_API_BASE_URL ?? "https://api.wave.com").replace(/\/$/, "");
// Optionnel : secret de signature des requetes, si la signature a ete activee
// sur la cle dans le Wave Business Portal (en-tete Wave-Signature).
export const WAVE_SIGNING_SECRET = process.env.WAVE_SIGNING_SECRET ?? "";

export type WaveMode = "live" | "mock";
export const WAVE_MODE: WaveMode = WAVE_API_KEY ? "live" : "mock";

export const WAVE_CURRENCY = "XOF";

// Une session de paiement Wave expire d'elle-meme apres 30 minutes.
export const CHECKOUT_TTL_MS = 30 * 60 * 1000;
// Nombre maximal de tentatives d'envoi d'un versement avant de le declarer en echec.
export const MAX_PAYOUT_ATTEMPTS = 5;
