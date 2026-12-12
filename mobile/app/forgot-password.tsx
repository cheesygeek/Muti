import { useState } from "react";
import { Text, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { forgotPassword, errorMessage } from "../src/api/auth";
import { Field, Button, ErrorBox, InfoBox, LinkText } from "../src/components/ui";
import { HomeLink } from "../src/components/HomeLink";
import { colors, spacing } from "../src/theme";

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim()) {
      setError("Entrez votre adresse e-mail.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, "Envoi impossible. Reessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <HomeLink />
      <Text style={styles.title}>Mot de passe oublie</Text>
      <Text style={styles.subtitle}>Entrez votre adresse e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.</Text>

      {sent ? (
        <InfoBox message="Si un compte existe avec cette adresse, un e-mail vient d'etre envoye. Le lien est valable 1 heure." />
      ) : (
        <>
          <Field
            label="Adresse e-mail"
            value={email}
            onChangeText={setEmail}
            placeholder="vous@exemple.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            editable={!loading}
          />
          <ErrorBox message={error} />
          <Button onPress={submit} loading={loading}>
            Envoyer le lien
          </Button>
        </>
      )}

      <View style={styles.back}>
        <LinkText onPress={() => router.replace("/login")}>Retour a la connexion</LinkText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1 },
  title: { fontSize: 24, fontWeight: "700", color: colors.primary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: spacing.lg, marginTop: spacing.xs },
  back: { alignItems: "center", marginTop: spacing.lg },
});
