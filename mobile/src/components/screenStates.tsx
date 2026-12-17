import { View, StyleSheet } from "react-native";
import { ApiError } from "../api/client";
import { colors, spacing } from "../theme";
import { Skeleton } from "./ui";

// Session refusee : seul cas ou l'on renvoie a la connexion.
export function isAuthError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}

// Message d'un echec de chargement : celui du serveur s'il a repondu,
// sinon (pas de reseau, serveur injoignable) un message lisible.
export function loadErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Vérifiez votre connexion internet, puis réessayez.";
}

// Squelette des espaces emprunteur et preteur : le bloc vert du haut avec un
// gros bloc a la taille du montant, puis trois lignes de liste.
export function DashboardLoading() {
  return (
    <View style={styles.screen} accessibilityRole="progressbar" accessibilityLabel="Chargement">
      <View style={styles.hero}>
        <Skeleton height={16} width={140} />
        <View style={{ height: spacing.lg }} />
        <Skeleton height={12} width={110} />
        <View style={{ height: spacing.sm }} />
        <Skeleton height={56} width="75%" radius={12} />
        <View style={{ height: spacing.md }} />
        <Skeleton height={56} radius={14} />
      </View>
      <Skeleton height={12} width={120} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.row}>
          <Skeleton height={18} width="45%" />
          <View style={{ height: spacing.sm }} />
          <Skeleton height={12} width="70%" />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.lg, backgroundColor: colors.background, overflow: "hidden" },
  hero: {
    backgroundColor: colors.primary,
    marginHorizontal: -spacing.lg,
    marginTop: -spacing.lg,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  row: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
