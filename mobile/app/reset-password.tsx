import { useState } from "react";
import { Text, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { resetPassword, errorMessage, MIN_PASSWORD_LENGTH } from "../src/api/auth";
import { PasswordField, Button, ErrorBox, InfoBox, LinkText } from "../src/components/ui";
import { colors, spacing } from "../src/theme";

// Ouverte depuis le lien de l'e-mail : /app/reset-password?token=...
export default function ResetPassword() {
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      await resetPassword(String(token), password);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, "Reinitialisation impossible. Reessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Nouveau mot de passe</Text>

      {!token ? (
        <ErrorBox message="Lien invalide. Refaites une demande depuis « Mot de passe oublie »." />
      ) : done ? (
        <>
          <InfoBox message="Mot de passe modifie. Vous pouvez vous connecter." />
          <Button onPress={() => router.replace("/login")}>Se connecter</Button>
        </>
      ) : (
        <>
          <Text style={styles.subtitle}>Choisissez un mot de passe d'au moins {MIN_PASSWORD_LENGTH} caracteres.</Text>
          <PasswordField
            label="Nouveau mot de passe"
            value={password}
            onChangeText={setPassword}
            autoComplete="new-password"
            editable={!loading}
            error={tooShort ? `Encore ${MIN_PASSWORD_LENGTH - password.length} caractere(s) minimum.` : undefined}
          />
          <PasswordField
            label="Confirmer le mot de passe"
            value={confirm}
            onChangeText={setConfirm}
            autoComplete="new-password"
            editable={!loading}
            error={mismatch ? "Les mots de passe ne correspondent pas." : undefined}
          />
          <ErrorBox message={error} />
          <Button onPress={submit} loading={loading} disabled={password.length < MIN_PASSWORD_LENGTH || confirm !== password}>
            Enregistrer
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
  title: { fontSize: 24, fontWeight: "700", color: colors.primary, marginBottom: spacing.sm },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: spacing.lg },
  back: { alignItems: "center", marginTop: spacing.lg },
});
