// Donnees de demonstration pour les captures stores.
// Base dediee (data/store/store.db), recreee a chaque lancement : personnes
// fictives, aucune donnee reelle, aucun paiement en attente (donc aucun
// bandeau "mode test").
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const DAY = 24 * 60 * 60 * 1000;
const iso = (d) => d.toISOString().replace("T", " ").slice(0, 19); // format datetime('now') de SQLite
const ago = (days) => iso(new Date(Date.now() - days * DAY));
const interest = (amount) => Math.round(amount * 0.019); // src/config/interestModel.ts

export const PASSWORD = randomBytes(12).toString("base64url");

// Comptes de demo. Les e-mails utilisent le domaine reserve example.com.
export const ACCOUNTS = {
  borrower: { email: "aminata.demo@example.com", first: "Aminata", last: "Koné", role: "borrower", kyc: "verified" },
  lender: { email: "kouadio.demo@example.com", first: "Kouadio", last: "Yao", role: "lender", kyc: "verified" },
  kyc: { email: "fatou.demo@example.com", first: "Fatou", last: "Traoré", role: "borrower", kyc: "pending" },
};
// Emprunteurs dont les demandes apparaissent dans l'espace preteur.
const OTHERS = [
  ["Ibrahim", "Diallo"],
  ["Mariam", "Ouattara"],
  ["Serge", "Kouassi"],
  ["Awa", "Bamba"],
  ["Jean-Marc", "N'Guessan"],
];

export function seed(dbPath) {
  const db = new Database(dbPath);
  const hash = bcrypt.hashSync(PASSWORD, 10);
  const addUser = db.prepare(
    `INSERT INTO users (phone_number, email, password_hash, first_name, last_name, name, email_verified_at, role, kyc_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  let phone = 10;
  const user = (email, first, last, role, kyc) =>
    Number(
      addUser.run(`+2250700000${phone++}`, email, hash, first, last, `${first} ${last}`, ago(200), role, kyc, ago(200))
        .lastInsertRowid
    );

  const ids = {};
  for (const [k, a] of Object.entries(ACCOUNTS)) ids[k] = user(a.email, a.first, a.last, a.role, a.kyc);
  const others = OTHERS.map(([f, l], i) => user(`demo${i}@example.com`, f, l, "borrower", "verified"));

  const addLoan = db.prepare(
    `INSERT INTO loans (borrower_id, amount, tenor_days, status, requested_at, funded_at, due_at, repaid_at, interest_amount)
     VALUES (?, ?, 30, ?, ?, ?, ?, ?, ?)`
  );
  const addFunding = db.prepare(`INSERT INTO fundings (loan_id, lender_id, amount, funded_at) VALUES (?, ?, ?, ?)`);

  // Pret finance par le preteur de demo. startDays : il y a combien de jours.
  function funded(borrower, amount, startDays, repaid) {
    const loanId = Number(
      addLoan.run(
        borrower,
        amount,
        repaid ? "repaid" : "active",
        ago(startDays + 1),
        ago(startDays),
        ago(startDays - 30),
        repaid ? ago(startDays - 27) : null,
        interest(amount)
      ).lastInsertRowid
    );
    addFunding.run(loanId, ids.lender, amount, ago(startDays));
    return loanId;
  }

  // Historique de l'emprunteuse : trois prets rembourses, aucun en cours.
  funded(ids.borrower, 30_000, 150, true);
  funded(ids.borrower, 50_000, 100, true);
  funded(ids.borrower, 75_000, 55, true);

  // Portefeuille du preteur : en plus des trois ci-dessus, deux prets en cours.
  funded(others[3], 60_000, 12, false);
  funded(others[4], 40_000, 20, false);

  // Demandes ouvertes, visibles dans l'espace preteur.
  [
    [others[0], 50_000, 0.1],
    [others[1], 25_000, 0.4],
    [others[2], 100_000, 1.2],
  ].forEach(([b, amount, days]) => addLoan.run(b, amount, "requested", ago(days), null, null, null, interest(amount)));

  db.close();
  return ids;
}

// Pret rembourse a l'instant (ecran de succes du remboursement).
export function addJustRepaid(dbPath, borrowerId, lenderId, amount) {
  const db = new Database(dbPath);
  const loanId = Number(
    db
      .prepare(
        `INSERT INTO loans (borrower_id, amount, tenor_days, status, requested_at, funded_at, due_at, repaid_at, interest_amount)
         VALUES (?, ?, 30, 'repaid', ?, ?, ?, ?, ?)`
      )
      .run(borrowerId, amount, ago(25), ago(24), ago(-6), ago(0), interest(amount)).lastInsertRowid
  );
  db.prepare(`INSERT INTO fundings (loan_id, lender_id, amount, funded_at) VALUES (?, ?, ?, ?)`).run(loanId, lenderId, amount, ago(24));
  db.close();
  return { loanId, due: amount + interest(amount) };
}
