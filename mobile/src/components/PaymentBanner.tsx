import { View, Text, Pressable, StyleSheet } from "react-native";
import type { Payment } from "../api/types";
import { colors, spacing, type } from "../theme";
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
                <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => openCheckout(p.checkout_url!)} accessibilityRole="button">
                  <Text style={styles.btnPrimaryText}>Reprendre le paiement</Text>
                </Pressable>
                <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => onCancel(p.id)} accessibilityRole="button">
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
  title: { ...type.label, color: "#0B5C8A", marginBottom: spacing.xs },
  text: { ...type.body, color: "#0B5C8A", lineHeight: 22 },
  row: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  btn: { flex: 1, borderRadius: 8, minHeight: 44, paddingVertical: 10, alignItems: "center", justifyContent: "center" },
  // Bleu Wave assombri : texte blanc a 5,4:1 (le #1DA1F2 d origine plafonnait a 2,8:1).
  btnPrimary: { backgroundColor: "#0A6EB4" },
  btnPrimaryText: { ...type.label, color: "#fff" },
  btnGhost: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border },
  btnGhostText: { ...type.label, color: colors.text },
});
