import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "../src/components/ui";
import { colors, spacing, type } from "../src/theme";

// Page ou Wave renvoie l'utilisateur apres le paiement. En cas de succes on
// retourne a l'accueil, qui verifie le paiement aupres du serveur ; en cas
// d'echec on explique et on propose de revenir.
export default function PaymentReturn() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  const router = useRouter();

  if (status !== "error") {
    return (
      <View style={[styles.container, styles.success]}>
        <View style={[styles.icon, styles.iconSuccess]}>
          <Text style={[styles.iconGlyph, { color: colors.primary }]}>✓</Text>
        </View>
        <Text style={[styles.status, { color: "#fff" }]}>Merci !</Text>
        <Text style={styles.successLabel}>Vérification de votre paiement…</Text>
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} />
        <Redirect href="/" />
      </View>
    );
  }
  return (
    <View style={styles.container}>
      <View style={[styles.icon, styles.iconError]}>
        <Text style={[styles.iconGlyph, { color: colors.danger }]}>✕</Text>
      </View>
      <Text style={[styles.status, { color: colors.danger }]}>Paiement non abouti</Text>
      <Text style={styles.text}>Le paiement a été refusé ou interrompu. Aucun montant n'a été prélevé par Muti.</Text>
      <View style={{ marginTop: spacing.lg, alignSelf: "stretch" }}>
        <Button onPress={() => router.replace("/")}>Retour</Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, backgroundColor: colors.background },
  success: { backgroundColor: colors.primary },
  icon: { width: 112, height: 112, borderRadius: 56, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  iconSuccess: { backgroundColor: colors.accent },
  iconError: { backgroundColor: "#FDE7E5" },
  iconGlyph: { ...type.display, lineHeight: 64 },
  status: { ...type.display, textAlign: "center" },
  successLabel: { ...type.label, color: colors.accent, marginTop: spacing.sm, textAlign: "center" },
  text: { ...type.body, color: colors.textMuted, textAlign: "center", marginTop: spacing.sm },
});
