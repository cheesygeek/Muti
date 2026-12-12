import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "../src/components/ui";
import { colors, spacing } from "../src/theme";

// Page ou Wave renvoie l'utilisateur apres le paiement. En cas de succes on
// retourne a l'accueil, qui verifie le paiement aupres du serveur ; en cas
// d'echec on explique et on propose de revenir.
export default function PaymentReturn() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  const router = useRouter();

  if (status !== "error") {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.text}>Verification de votre paiement…</Text>
        <Redirect href="/" />
      </View>
    );
  }
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Paiement non abouti</Text>
      <Text style={styles.text}>Le paiement a ete refuse ou interrompu. Aucun montant n'a ete preleve par Muti.</Text>
      <View style={{ marginTop: spacing.lg, alignSelf: "stretch" }}>
        <Button onPress={() => router.replace("/")}>Retour</Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, backgroundColor: colors.background },
  title: { fontSize: 20, fontWeight: "800", color: colors.danger, marginBottom: spacing.sm },
  text: { color: colors.textMuted, textAlign: "center", marginTop: spacing.sm },
});
