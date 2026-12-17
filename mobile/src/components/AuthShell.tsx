import type { ReactNode } from "react";
import { View, Text, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { Stack } from "expo-router";
import { HomeLink } from "./HomeLink";
import { colors, spacing, type } from "../theme";

// Hauteur approximative de l'en-tete de navigation, deja vert lui aussi.
const HEADER_HEIGHT = 64;
const SHEET_RADIUS = 28;

// Gabarit des ecrans d'authentification : bloc vert bord a bord (~40 % de
// l'ecran) avec "Muti" en display, puis le formulaire sur une feuille claire
// aux coins arrondis qui chevauche le bloc vert.
export function AuthShell({
  title,
  withHeader = true,
  homeLink = false,
  children,
}: {
  /** Nom de l'ecran, affiche en label or sous "Muti". */
  title: string;
  /** false si l'ecran masque l'en-tete de navigation (connexion). */
  withHeader?: boolean;
  /** Lien "Retour a l'accueil" (web uniquement). */
  homeLink?: boolean;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const heroHeight = Math.max(220, Math.round(height * 0.4) - (withHeader ? HEADER_HEIGHT : 0));

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShadowVisible: false }} />
      <View style={[styles.hero, { minHeight: heroHeight }]}>
        {homeLink ? <HomeLink light /> : null}
        <View style={styles.heroText}>
          <Text style={styles.brand}>Muti</Text>
          <Text style={styles.title}>{title}</Text>
        </View>
      </View>
      <View style={styles.sheet}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, backgroundColor: colors.primary },
  hero: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: SHEET_RADIUS + spacing.lg,
  },
  heroText: { flex: 1, justifyContent: "flex-end" },
  brand: { ...type.display, color: "#fff" },
  title: { ...type.label, color: colors.accent, marginTop: spacing.xs },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    marginTop: -SHEET_RADIUS,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
});
