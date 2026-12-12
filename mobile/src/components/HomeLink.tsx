import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { colors, spacing } from "../theme";

// Retour au site (page d'accueil Muti, hors de l'app). Uniquement sur le web :
// les apps iOS/Android n'ont pas de page d'accueil a laquelle revenir.
export function HomeLink() {
  if (Platform.OS !== "web") return null;
  return (
    <Pressable onPress={() => window.location.assign("/")} style={styles.link} accessibilityRole="link" hitSlop={8}>
      <Text style={styles.text}>← Retour à l'accueil</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: "flex-start", marginBottom: spacing.lg },
  text: { color: colors.primary, fontWeight: "600", fontSize: 14 },
});
