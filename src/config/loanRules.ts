// Bornes de pret decidees par le porteur du projet (mises a jour le 2026-08-13,
// remplacent les 50k-500k du one-pager initial).

export const LOAN_MIN_AMOUNT = 10_000; // XOF
export const LOAN_MAX_AMOUNT = 100_000; // XOF
export const LOAN_TENOR_DAYS = 30;

// Les demandes de pret sont ouvertes en permanence (la fenetre du 25 au 5 du
// cahier des charges, section 4, a ete retiree le 2026-12-17).

// Rappel automatique envoye avant l'echeance du remboursement.
export const REMINDER_DAYS_BEFORE_DUE = 2;
