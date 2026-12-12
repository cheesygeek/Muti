import type { Email } from "./email.js";

type Template = Omit<Email, "to">;

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function layout(title: string, bodyHtml: string, button?: { label: string; url: string }): string {
  const btn = button
    ? `<p style="margin:28px 0"><a href="${esc(button.url)}" style="background:#0B4F3F;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">${esc(button.label)}</a></p>
       <p style="font-size:12px;color:#6B6B6B">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>${esc(button.url)}</p>`
    : "";
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#F4F6F5;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <div style="font-size:26px;font-weight:800;color:#0B4F3F;margin-bottom:20px">Muti</div>
    <div style="background:#fff;border-radius:14px;padding:28px;color:#1C1C1C;line-height:1.55">
      <h1 style="font-size:20px;margin:0 0 14px;color:#0B4F3F">${esc(title)}</h1>
      ${bodyHtml}${btn}
    </div>
    <p style="font-size:12px;color:#6B6B6B;margin-top:18px">Muti - plateforme de micro-credit entre particuliers.</p>
  </div></body></html>`;
}

export function verifyEmailTemplate(firstName: string, url: string): Template {
  return {
    subject: "Confirmez votre adresse e-mail Muti",
    html: layout(
      "Confirmez votre adresse e-mail",
      `<p>Bonjour ${esc(firstName)}, bienvenue sur Muti !</p><p>Confirmez votre adresse e-mail pour securiser votre compte. Ce lien est valable 24 heures.</p>`,
      { label: "Confirmer mon e-mail", url }
    ),
    text: `Bonjour ${firstName}, bienvenue sur Muti !\n\nConfirmez votre adresse e-mail (lien valable 24 h) :\n${url}\n`,
  };
}

export function resetPasswordTemplate(firstName: string, url: string): Template {
  return {
    subject: "Reinitialisation de votre mot de passe Muti",
    html: layout(
      "Reinitialiser votre mot de passe",
      `<p>Bonjour ${esc(firstName)},</p><p>Vous avez demande a reinitialiser votre mot de passe. Ce lien est valable 1 heure. Si vous n'etes pas a l'origine de cette demande, ignorez simplement cet e-mail.</p>`,
      { label: "Choisir un nouveau mot de passe", url }
    ),
    text: `Bonjour ${firstName},\n\nReinitialisez votre mot de passe (lien valable 1 h) :\n${url}\n\nSi vous n'etes pas a l'origine de cette demande, ignorez cet e-mail.\n`,
  };
}

export function passwordChangedTemplate(firstName: string): Template {
  return {
    subject: "Votre mot de passe Muti a ete modifie",
    html: layout(
      "Mot de passe modifie",
      `<p>Bonjour ${esc(firstName)},</p><p>Le mot de passe de votre compte Muti vient d'etre modifie. Vous avez ete deconnecte de vos autres appareils.</p><p>Si ce n'est pas vous, reinitialisez immediatement votre mot de passe depuis la page de connexion et contactez-nous.</p>`
    ),
    text: `Bonjour ${firstName},\n\nLe mot de passe de votre compte Muti vient d'etre modifie. Si ce n'est pas vous, reinitialisez-le immediatement depuis la page de connexion.\n`,
  };
}
