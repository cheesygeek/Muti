import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { resendVerification, errorMessage } from "../api/auth";
import { colors, spacing } from "../theme";

// Rappel (non bloquant) tant que l'adresse e-mail n'est pas confirmee.
export function EmailBanner({ verified }: { verified: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  if (verified) return null;

  async function resend() {
    setState("sending");
    setError(null);
    try {
      await resendVerification();
      setState("sent");
    } catch (err) {
      setError(errorMessage(err, "Envoi impossible."));
      setState("idle");
    }
  }

  return (
    <View style={styles.banner}>
      <Text style={styles.text}>
        {state === "sent"
          ? "E-mail envoye : cliquez sur le lien recu pour confirmer votre adresse."
          : "Confirmez votre adresse e-mail pour securiser votre compte."}
      </Text>
      {state !== "sent" ? (
        <Pressable onPress={resend} disabled={state === "sending"} hitSlop={8}>
          <Text style={styles.link}>{state === "sending" ? "Envoi..." : "Renvoyer l'e-mail"}</Text>
        </Pressable>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: "#FFF4D6", borderRadius: 10, padding: spacing.md, marginBottom: spacing.md },
  text: { color: "#7A5B00", fontSize: 13 },
  link: { color: colors.primary, fontWeight: "700", fontSize: 13, marginTop: spacing.xs },
  error: { color: colors.danger, fontSize: 12, marginTop: spacing.xs },
});
