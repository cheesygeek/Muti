import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { colors, spacing, type } from "../theme";

// Retour au site (page d'accueil Muti, hors de l'app). Uniquement sur le web :
// les apps iOS/Android n'ont pas de page d'accueil a laquelle revenir.
// light : version claire, pour un fond vert.
export function HomeLink({ light = false }: { light?: boolean }) {
  if (Platform.OS !== "web") return null;
  return (
    <Pressable onPress={() => window.location.assign("/")} style={styles.link} accessibilityRole="link">
      <Text style={[styles.text, light && styles.textLight]}>← Retour à l'accueil</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginBottom: spacing.sm },
  text: { ...type.label, color: colors.primary },
  textLight: { color: "rgba(255,255,255,0.8)" },
});
