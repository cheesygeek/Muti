import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { hasSession } from "../src/api/client";
import { verifyEmail, errorMessage } from "../src/api/auth";
import { Button, ErrorBox, InfoBox } from "../src/components/ui";
import { AuthShell } from "../src/components/AuthShell";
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
        setError(errorMessage(err, "Vérification impossible."));
        setStatus("error");
      });
  }, [token]);

  async function next() {
    router.replace((await hasSession()) ? "/" : "/login");
  }

  return (
    <AuthShell title="Adresse e-mail">
      {status === "loading" ? <ActivityIndicator size="large" color={colors.primary} style={styles.spinner} /> : null}
      {status === "ok" ? <InfoBox message="Votre adresse e-mail est confirmée. Merci !" /> : null}
      {status === "error" ? <ErrorBox message={error} /> : null}
      {status !== "loading" ? <Button onPress={next}>Continuer</Button> : null}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  spinner: { marginVertical: spacing.lg },
});
