import { Router } from "express";
import { getMockSession, settleMockSession } from "../wave/mockClient.js";
import { formatXOF } from "../lib/format.js";

// Page de paiement simulee (mode test) : remplace l'app Wave. Aucun argent ne
// bouge. Deux boutons : payer, ou simuler un echec de paiement.
export const mockWaveRouter = Router();

const esc = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function page(body: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Wave (simulation)</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#eaf6ff;display:flex;justify-content:center;padding:24px}
.card{background:#fff;border-radius:16px;max-width:420px;width:100%;padding:24px;box-shadow:0 4px 20px rgba(0,0,0,.08)}
.badge{background:#fde68a;color:#7a5b00;border-radius:8px;padding:8px 12px;font-size:13px;font-weight:600;margin-bottom:16px}
h1{margin:0 0 4px;font-size:20px;color:#1da1f2}.amount{font-size:32px;font-weight:800;margin:12px 0}
button{width:100%;border:0;border-radius:10px;padding:14px;font-size:16px;font-weight:700;cursor:pointer;margin-top:10px}
.pay{background:#1da1f2;color:#fff}.fail{background:#f1f5f9;color:#334155}
p{color:#475569;font-size:14px}
</style></head><body><div class="card">
<div class="badge">SIMULATION — mode test Muti. Aucun argent reel n'est debite.</div>${body}</div></body></html>`;
}

mockWaveRouter.get("/pay/:id", (req, res) => {
  const s = getMockSession(req.params.id);
  if (!s) {
    res.status(404).send(page("<h1>Wave</h1><p>Session de paiement introuvable ou expiree.</p>"));
    return;
  }
  if (s.checkout_status !== "open") {
    res.send(
      page(`<h1>Wave</h1><p>Cette session est ${s.checkout_status === "complete" ? "deja payee" : "expiree"}.</p>
<p><a href="${esc(s.success_url)}">Retour a Muti</a></p>`)
    );
    return;
  }
  const id = esc(s.id);
  res.send(
    page(`<h1>Wave</h1><p>Paiement a Muti</p><div class="amount">${esc(formatXOF(s.amount_number))}</div>
<form method="post" action="/mock-wave/pay/${id}/ok"><button class="pay">Payer avec Wave</button></form>
<form method="post" action="/mock-wave/pay/${id}/fail"><button class="fail">Simuler un echec de paiement</button></form>`)
  );
});

function settle(ok: boolean) {
  return (req: import("express").Request, res: import("express").Response) => {
    const s = settleMockSession(req.params.id, ok);
    if (!s) {
      res.status(404).send(page("<h1>Wave</h1><p>Session introuvable.</p>"));
      return;
    }
    res.redirect(303, ok && s.payment_status === "succeeded" ? s.success_url : s.error_url);
  };
}
mockWaveRouter.post("/pay/:id/ok", settle(true));
mockWaveRouter.post("/pay/:id/fail", settle(false));
