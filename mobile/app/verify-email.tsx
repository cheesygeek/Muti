import { useEffect, useState } from "react";
import { Text, View, ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { hasSession } from "../src/api/client";
import { verifyEmail, errorMessage } from "../src/api/auth";
import { Button, ErrorBox, InfoBox } from "../src/components/ui";
import { colors, spacing } from "../src/theme";

// Ouverte depuis le lien de l'e-mail : /app/verify-email?token=...
export default function VerifyEmail() {
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Lien invalide.");
      setStatus("error");
      return;
    }
    verifyEmail(String(token))
      .then(() => setStatus("ok"))
      .catch((err) => {
        setError(errorMessage(err, "Verification impossible."));
        setStatus("error");
      });
  }, [token]);

  async function next() {
    router.replace((await hasSession()) ? "/" : "/login");
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Adresse e-mail</Text>
      {status === "loading" ? <ActivityIndicator size="large" color={colors.primary} /> : null}
      {status === "ok" ? <InfoBox message="Votre adresse e-mail est confirmee. Merci !" /> : null}
      {status === "error" ? <ErrorBox message={error} /> : null}
      {status !== "loading" ? <Button onPress={next}>Continuer</Button> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, justifyContent: "center", backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: "700", color: colors.primary, marginBottom: spacing.lg },
});
