export function formatXOF(amount: number): string {
  return `${amount.toLocaleString("fr-FR")} XOF`;
}

export const STATUS_LABELS: Record<string, string> = {
  requested: "En attente de financement",
  active: "Actif",
  repaid: "Rembourse",
  late: "En retard",
  cancelled: "Annule",
};

// Nombre de jours (arrondi au superieur) avant une echeance ISO ; negatif si depassee.
export function daysUntil(iso: string, now: Date = new Date()): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}
