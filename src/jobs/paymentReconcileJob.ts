import { reconcilePayments } from "../services/paymentService.js";

// Toutes les minutes : confirme les paiements Wave en attente et relance les
// versements en cours (Wave ne documente pas de webhook, on interroge).
const INTERVAL_MS = 60 * 1000;

export function startPaymentReconcileJob(): void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await reconcilePayments();
    } catch (err) {
      console.error("Echec de la reconciliation des paiements :", err);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 5_000).unref();
  setInterval(tick, INTERVAL_MS).unref();
}
