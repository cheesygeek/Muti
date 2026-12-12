import { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { hasSession, apiGet } from "../src/api/client";
import { homeRouteFor } from "../src/api/auth";
import type { User } from "../src/api/types";
import { colors } from "../src/theme";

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
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
});
