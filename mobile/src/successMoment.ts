import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

// Paiement Wave lance depuis l'app, retenu le temps qu'il soit confirme.
// Sur le web, payer fait quitter la page : sans cette note, l'ecran ne saurait
// pas au retour qu'il doit feliciter l'utilisateur.
export type PendingSuccess = { kind: "repayment" | "funding"; loanId: number; amount: number; at: number };

const KEY = "muti_pending_success";
const MAX_AGE_MS = 60 * 60 * 1000; // au-dela d'une heure, on oublie
const isWeb = Platform.OS === "web";

export async function rememberPayment(kind: PendingSuccess["kind"], loanId: number, amount: number): Promise<void> {
  const value = JSON.stringify({ kind, loanId, amount, at: Date.now() } satisfies PendingSuccess);
  if (isWeb) window.localStorage.setItem(KEY, value);
  else await SecureStore.setItemAsync(KEY, value);
}

async function clear(): Promise<void> {
  if (isWeb) window.localStorage.removeItem(KEY);
  else await SecureStore.deleteItemAsync(KEY);
}

// Renvoie le paiement retenu s'il est maintenant confirme (et l'oublie),
// sinon null. `confirmed` dit, a partir des donnees fraichement chargees,
// si le pret retenu a bien change d'etat.
export async function takeConfirmed(
  kind: PendingSuccess["kind"],
  confirmed: (p: PendingSuccess) => boolean
): Promise<PendingSuccess | null> {
  const raw = isWeb ? window.localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  let p: PendingSuccess;
  try {
    p = JSON.parse(raw);
  } catch {
    await clear();
    return null;
  }
  if (p.kind !== kind) return null;
  if (confirmed(p)) {
    await clear();
    return p;
  }
  if (Date.now() - p.at > MAX_AGE_MS) await clear();
  return null;
}
