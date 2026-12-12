import { EMAIL_FROM, RESEND_API_KEY } from "../config/email.js";

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(RESEND_API_KEY);
}

// Leve une erreur si l'envoi echoue ; l'appelant decide s'il doit la propager.
export async function sendEmail(email: Email): Promise<void> {
  if (!RESEND_API_KEY) {
    console.warn(`[email non configure] A: ${email.to} | ${email.subject}\n${email.text}`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: email.to,
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend a repondu ${response.status} : ${(await response.text()).slice(0, 300)}`);
  }
}
