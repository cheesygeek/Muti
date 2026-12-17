import type { Email } from "./email.js";

type Template = Omit<Email, "to">;

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Charte des e-mails. CSS inline et tables uniquement : Gmail retire les
// <style>, Outlook (moteur Word) ignore flex, max-width et la plupart des div.
const C = {
  green: "#0B4F3F",
  gold: "#E8C15C",
  cream: "#FBF8F0",
  ink: "#14211C",
  muted: "#5C6B65",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// Montant mis en avant (echeance, remboursement, pret finance) : label au-dessus.
export function amountBlock(label: string, value: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
  <tr><td style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:0.8px;text-transform:uppercase;color:${C.muted};padding-bottom:4px">${esc(label)}</td></tr>
  <tr><td style="font-family:${FONT};font-size:40px;line-height:46px;font-weight:800;color:${C.green};letter-spacing:-1px">${esc(value)}</td></tr>
</table>`;
}

// Bouton d'action : une cellule de table coloree, lisible meme sans border-radius
// (Outlook l'ignore), suivie du lien en clair pour les clients qui bloquent tout.
export function emailButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 20px">
  <tr><td bgcolor="${C.gold}" style="background:${C.gold};border-radius:14px">
    <a href="${esc(url)}" style="display:inline-block;padding:16px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:${C.green};text-decoration:none;border-radius:14px">${esc(label)}</a>
  </td></tr>
</table>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:18px;color:${C.muted}">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br><a href="${esc(url)}" style="color:${C.green};word-break:break-all">${esc(url)}</a></p>`;
}

// Paragraphe de corps : 16px, interligne 1.5.
export function p(html: string): string {
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${C.ink}">${html}</p>`;
}

// Layout commun a tous les e-mails : bandeau vert, corps creme, pied de page.
// `subtitle` s'affiche sous "Muti" dans le bandeau ; `content` est du HTML deja echappe.
export function wrapEmail(content: string, subtitle = "Micro-credit entre particuliers"): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.cream}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" style="background:${C.cream}">
  <tr><td align="center" style="padding:0">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
      <tr><td bgcolor="${C.green}" style="background:${C.green};padding:36px 32px 28px">
        <div style="font-family:${FONT};font-size:32px;line-height:36px;font-weight:800;color:#FFFFFF;letter-spacing:-0.5px">Muti</div>
        <div style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;letter-spacing:0.8px;text-transform:uppercase;color:${C.gold};padding-top:6px">${esc(subtitle)}</div>
      </td></tr>
      <tr><td bgcolor="${C.cream}" style="background:${C.cream};padding:32px;font-family:${FONT};font-size:16px;line-height:24px;color:${C.ink}">
        ${content}
      </td></tr>
      <tr><td style="padding:0 32px 32px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.muted}">
        Muti - plateforme de micro-credit entre particuliers.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

export function verifyEmailTemplate(firstName: string, url: string): Template {
  return {
    subject: "Confirmez votre adresse e-mail Muti",
    html: wrapEmail(
      p(`Bonjour ${esc(firstName)}, bienvenue sur Muti !`) +
        p("Confirmez votre adresse e-mail pour securiser votre compte. Ce lien est valable 24 heures.") +
        emailButton("Confirmer mon e-mail", url),
      "Confirmez votre adresse e-mail"
    ),
    text: `Bonjour ${firstName}, bienvenue sur Muti !\n\nConfirmez votre adresse e-mail (lien valable 24 h) :\n${url}\n`,
  };
}

export function resetPasswordTemplate(firstName: string, url: string): Template {
  return {
    subject: "Reinitialisation de votre mot de passe Muti",
    html: wrapEmail(
      p(`Bonjour ${esc(firstName)},`) +
        p("Vous avez demande a reinitialiser votre mot de passe. Ce lien est valable 1 heure. Si vous n'etes pas a l'origine de cette demande, ignorez simplement cet e-mail.") +
        emailButton("Choisir un nouveau mot de passe", url),
      "Reinitialiser votre mot de passe"
    ),
    text: `Bonjour ${firstName},\n\nReinitialisez votre mot de passe (lien valable 1 h) :\n${url}\n\nSi vous n'etes pas a l'origine de cette demande, ignorez cet e-mail.\n`,
  };
}

export function passwordChangedTemplate(firstName: string): Template {
  return {
    subject: "Votre mot de passe Muti a ete modifie",
    html: wrapEmail(
      p(`Bonjour ${esc(firstName)},`) +
        p("Le mot de passe de votre compte Muti vient d'etre modifie. Vous avez ete deconnecte de vos autres appareils.") +
        p("Si ce n'est pas vous, reinitialisez immediatement votre mot de passe depuis la page de connexion et contactez-nous."),
      "Mot de passe modifie"
    ),
    text: `Bonjour ${firstName},\n\nLe mot de passe de votre compte Muti vient d'etre modifie. Si ce n'est pas vous, reinitialisez-le immediatement depuis la page de connexion.\n`,
  };
}
