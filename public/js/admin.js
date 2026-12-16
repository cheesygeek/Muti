const summaryEl = document.getElementById("summary");
const usersBody = document.querySelector("#users-table tbody");
const loansBody = document.querySelector("#loans-table tbody");
const paymentsBody = document.querySelector("#payments-table tbody");
const paymentsMode = document.getElementById("payments-mode");
const refreshBtn = document.getElementById("refresh-btn");

const PAYMENT_KINDS = {
  funding: "Financement (recu)",
  disbursement: "Versement emprunteur",
  repayment: "Remboursement (recu)",
  lender_payout: "Reversement preteur",
};
const PAYMENT_STATUSES = {
  pending: "En cours",
  succeeded: "Reussi",
  failed: "Echec",
  expired: "Expire",
  refunded: "Rembourse",
};

function fmtXOF(n) {
  return n.toLocaleString("fr-FR") + " XOF";
}

// Les noms viennent des utilisateurs : toujours echapper avant d'injecter en HTML.
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function fmtDate(s) {
  if (!s) return "—";
  return s.replace("T", " ").slice(0, 16);
}

function kycLinks(u) {
  const links = [];
  if (u.kyc_id_media_filename) links.push(`<a href="/api/admin/kyc/${u.id}/id" target="_blank">ID</a>`);
  if (u.kyc_contract_media_filename) links.push(`<a href="/api/admin/kyc/${u.id}/contract" target="_blank">Contrat</a>`);
  if (links.length === 0 && u.kyc_media_filename) {
    links.push(`<a href="/api/admin/kyc/${u.id}" target="_blank">Justificatif</a>`);
  }
  return links.length > 0 ? links.join(" · ") : "—";
}

async function loadOverview() {
  const res = await fetch("/api/admin/overview");
  const data = await res.json();

  summaryEl.innerHTML = "";
  const cards = [
    ["Paiements a traiter", data.summary.payments_to_handle, data.summary.payments_to_handle > 0],
    ["Emprunteurs", data.summary.total_borrowers],
    ["Preteurs", data.summary.total_lenders],
    ["Prets actifs", data.summary.active_loans],
    ["Prets en retard", data.summary.late_loans],
    ["Frais collectes", fmtXOF(data.summary.total_fees_collected)],
    ["Marge plateforme", fmtXOF(data.summary.total_platform_revenue)],
    ["Fonds de reserve", fmtXOF(data.summary.total_reserve_fund)],
  ];
  for (const [label, value, alert] of cards) {
    const card = document.createElement("div");
    card.className = alert ? "card alert" : "card";
    card.innerHTML = `<div class="value">${value}</div><div class="label">${label}</div>`;
    summaryEl.appendChild(card);
  }

  paymentsMode.textContent = data.payments_mode === "mock" ? "mode test : aucun argent reel" : "";
  paymentsBody.innerHTML = data.payments.length ? "" : '<tr><td colspan="8">Aucun paiement pour le moment.</td></tr>';
  for (const p of data.payments) {
    const tr = document.createElement("tr");
    if (p.attention) tr.className = "needs-attention";
    const detail = [p.attention ? `<strong>${esc(p.attention)}</strong>` : "", esc(p.error), p.wave_id ? `<code>${esc(p.wave_id)}</code>` : ""]
      .filter(Boolean)
      .join("<br>");
    tr.innerHTML = `
      <td>${p.id}</td>
      <td>${fmtDate(p.created_at)}</td>
      <td>${PAYMENT_KINDS[p.kind] ?? esc(p.kind)}</td>
      <td>#${p.loan_id}</td>
      <td>${esc(p.person_name) || "—"}<br><small>${esc(p.person_phone)}</small></td>
      <td>${fmtXOF(p.amount)}</td>
      <td><span class="status-pill pay-${p.status}">${PAYMENT_STATUSES[p.status] ?? esc(p.status)}</span></td>
      <td>${detail || "—"}</td>
    `;
    paymentsBody.appendChild(tr);
  }

  usersBody.innerHTML = "";
  for (const u of data.users) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${u.id}</td>
      <td>${esc(u.name || [u.first_name, u.last_name].filter(Boolean).join(" ")) || "—"}</td>
      <td>${esc(u.email) || "—"}${u.email && !u.email_verified_at ? " (non verifie)" : ""}</td>
      <td>${esc(u.phone_number)}</td>
      <td>${u.role ?? "—"}</td>
      <td>${u.kyc_status}</td>
      <td>${kycLinks(u)}</td>
      <td>${fmtDate(u.created_at)}</td>
    `;
    usersBody.appendChild(tr);
  }

  loansBody.innerHTML = "";
  for (const l of data.loans) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${l.id}</td>
      <td>${esc(l.borrower_name) || "—"}</td>
      <td>${esc(l.lender_name) || "—"}</td>
      <td>${fmtXOF(l.amount)}</td>
      <td><span class="status-pill status-${l.status}">${l.status}</span></td>
      <td>${fmtDate(l.requested_at)}</td>
      <td>${fmtDate(l.due_at)}</td>
    `;
    loansBody.appendChild(tr);
  }
}

refreshBtn.addEventListener("click", loadOverview);
loadOverview();
setInterval(loadOverview, 8000);
