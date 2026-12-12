import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { apiGet, apiPost } from "./api/client";
import type { Payment } from "./api/types";

// Suit les paiements Wave en cours de l'utilisateur. Le serveur interroge Wave
// a chaque appel ; tant qu'il reste un paiement en cours on re-verifie toutes
// les 4 secondes, et des que tout est regle on appelle onSettled (pour
// recharger les prets). Se relance a chaque retour sur l'ecran, ce qui couvre
// le retour depuis la page de paiement.
export function usePendingPayments(onSettled: () => void) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [mode, setMode] = useState<"live" | "mock" | null>(null);
  const previous = useRef(0);
  const settled = useRef(onSettled);
  settled.current = onSettled;

  const refresh = useCallback(async () => {
    try {
      const res = await apiGet<{ payments: Payment[]; mode: "live" | "mock" }>("/api/mobile/payments/pending");
      setPayments(res.payments);
      setMode(res.mode);
      if (previous.current > 0 && res.payments.length === 0) settled.current();
      previous.current = res.payments.length;
      return res.payments.length;
    } catch {
      return previous.current;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const loop = async () => {
        const count = await refresh();
        if (!stopped && count > 0) timer = setTimeout(loop, 4000);
      };
      loop();
      return () => {
        stopped = true;
        if (timer) clearTimeout(timer);
      };
    }, [refresh])
  );

  const cancel = useCallback(
    async (id: number) => {
      try {
        previous.current = 0; // un abandon n'est pas un paiement regle : pas de rechargement force
        await apiPost(`/api/mobile/payments/${id}/cancel`);
      } catch {
        /* le prochain rafraichissement montrera l'etat reel */
      }
      await refresh();
    },
    [refresh]
  );

  // Redemarre le suivi (ex. juste apres avoir ouvert un paiement sur mobile).
  const track = useCallback(() => {
    previous.current = Math.max(previous.current, 1);
    return refresh();
  }, [refresh]);

  return { payments, mode, refresh, cancel, track };
}
