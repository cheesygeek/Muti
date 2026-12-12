CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone_number TEXT UNIQUE NOT NULL,
  email TEXT,
  password_hash TEXT,
  first_name TEXT,
  last_name TEXT,
  email_verified_at TEXT,
  name TEXT,
  role TEXT CHECK(role IN ('borrower','lender')),
  kyc_status TEXT NOT NULL DEFAULT 'pending' CHECK(kyc_status IN ('pending','submitted','verified','rejected')),
  kyc_proof_stub TEXT,
  kyc_media_filename TEXT,
  kyc_media_content_type TEXT,
  kyc_id_media_filename TEXT,
  kyc_id_media_content_type TEXT,
  kyc_contract_media_filename TEXT,
  kyc_contract_media_content_type TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  borrower_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  tenor_days INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','active','repaid','late','cancelled')),
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  funded_at TEXT,
  due_at TEXT,
  repaid_at TEXT,
  origination_fee INTEGER,
  interest_amount INTEGER,
  late_fee_applied INTEGER,
  reminder_sent_at TEXT
);

CREATE TABLE IF NOT EXISTS fundings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  loan_id INTEGER NOT NULL UNIQUE REFERENCES loans(id),
  lender_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  funded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  entry_type TEXT NOT NULL CHECK(entry_type IN
    ('origination_fee','service_fee','late_fee','principal_repayment','interest_spread','lender_payout',
     'platform_revenue','reserve_fund')),
  amount INTEGER NOT NULL,
  party TEXT NOT NULL CHECK(party IN ('platform','borrower','lender')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  note TEXT
);

-- Sessions : jeton de rafraichissement (rotation), hash SHA-256 uniquement.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Jetons a usage unique envoyes par e-mail (hash SHA-256 uniquement).
CREATE TABLE IF NOT EXISTS email_verifications (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Jetons de notification push (Expo), un par appareil.
CREATE TABLE IF NOT EXISTS push_tokens (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  platform TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Mouvements d'argent via Wave. direction 'in' : un utilisateur paie Muti
-- (financement par le preteur, remboursement par l'emprunteur) ; 'out' : Muti
-- verse de l'argent (versement du pret a l'emprunteur, reversement au preteur).
-- client_reference est la reference envoyee a Wave ; effects_applied_at marque
-- les consequences metier (pret finance, pret rembourse, versement) comme faites.
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('funding','disbursement','repayment','lender_payout')),
  direction TEXT NOT NULL CHECK(direction IN ('in','out')),
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','succeeded','failed','expired','refunded')),
  client_reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT,
  wave_id TEXT,
  checkout_url TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  effects_applied_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);
CREATE INDEX IF NOT EXISTS idx_loans_borrower ON loans(borrower_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_ledger_loan ON ledger_entries(loan_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_loan ON payments(loan_id);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
