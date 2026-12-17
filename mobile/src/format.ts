export function formatXOF(amount: number): string {
  return `${amount.toLocaleString("fr-FR")} XOF`;
}

// Version lue par les lecteurs d'ecran : "50 000 francs CFA" plutot que "X O F".
export function spokenXOF(amount: number): string {
  return `${amount.toLocaleString("fr-FR")} francs CFA`;
}

export const STATUS_LABELS: Record<string, string> = {
  requested: "En attente de financement",
  active: "Actif",
  repaid: "Remboursé",
  late: "En retard",
  cancelled: "Annulé",
};

// Nombre de jours (arrondi au superieur) avant une echeance ISO ; negatif si depassee.
export function daysUntil(iso: string, now: Date = new Date()): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

// Les dates SQLite ("2026-12-12 17:37:09") sont en UTC sans fuseau : on les
// convertit en ISO pour que tous les navigateurs/moteurs les lisent pareil.
export function parseDate(value: string): Date {
  return new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
}

export function formatDate(value: string): string {
  return parseDate(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
