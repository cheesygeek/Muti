import { useEffect } from "react";
import { View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { hasSession, apiGet } from "../src/api/client";
import { homeRouteFor } from "../src/api/auth";
import type { User } from "../src/api/types";
import { colors, spacing, type } from "../src/theme";

export default function Splash() {
  const router = useRouter();

  useEffect(() => {
    (async () => {
      if (!(await hasSession())) {
        router.replace("/login");
        return;
      }
      try {
        const { user } = await apiGet<{ user: User }>("/api/mobile/me");
        router.replace(homeRouteFor(user));
      } catch {
        // Session refusee ou serveur injoignable : retour a la connexion.
        router.replace("/login");
      }
    })();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>Muti</Text>
      <ActivityIndicator size="large" color={colors.accent} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Meme vert que le splash natif (app.json) : pas de flash au passage.
  container: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  brand: { ...type.display, color: "#fff" },
  spinner: { marginTop: spacing.lg },
});
