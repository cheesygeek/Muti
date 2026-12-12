import { View, Text, Pressable, StyleSheet } from "react-native";
import type { Payment } from "../api/types";
import { colors, spacing } from "../theme";
import { formatXOF } from "../format";
import { openCheckout } from "../payments";

const LABELS: Record<Payment["kind"], string> = {
  funding: "Paiement du financement",
  repayment: "Paiement du remboursement",
  disbursement: "Versement du pret sur votre compte Wave",
  lender_payout: "Versement de votre remboursement sur votre compte Wave",
};

// Paiements Wave en cours : a finaliser (avec un bouton pour reprendre ou
// annuler) ou deja payes et en cours de traitement.
export function PaymentBanner({
  payments,
  mode,
  onCancel,
}: {
  payments: Payment[];
  mode: "live" | "mock" | null;
  onCancel: (id: number) => void;
}) {
  if (payments.length === 0) return null;
  return (
    <>
      {payments.map((p) => (
        <View key={p.id} style={styles.box}>
          <Text style={styles.title}>
            {LABELS[p.kind]} · {formatXOF(p.amount)}
          </Text>
          {p.checkout_url ? (
            <>
              <Text style={styles.text}>
                Le paiement n'est pas encore confirme. Terminez-le sur Wave, ou annulez-le.
                {mode === "mock" ? " (Mode test : simulation, aucun argent reel.)" : ""}
              </Text>
              <View style={styles.row}>
                <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => openCheckout(p.checkout_url!)}>
                  <Text style={styles.btnPrimaryText}>Reprendre le paiement</Text>
                </Pressable>
                <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => onCancel(p.id)}>
                  <Text style={styles.btnGhostText}>Annuler</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <Text style={styles.text}>En cours de traitement, cela prend quelques instants…</Text>
          )}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: "#E6F4FD", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  title: { color: "#0B5C8A", fontWeight: "700", fontSize: 14, marginBottom: 2 },
  text: { color: "#0B5C8A", fontSize: 13, lineHeight: 18 },
  row: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  btn: { flex: 1, borderRadius: 8, paddingVertical: 10, alignItems: "center" },
  btnPrimary: { backgroundColor: "#1DA1F2" },
  btnPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  btnGhost: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border },
  btnGhostText: { color: colors.text, fontWeight: "600", fontSize: 13 },
});
