import { useState } from "react";
import { Text, ScrollView, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { changePassword, errorMessage, MIN_PASSWORD_LENGTH } from "../src/api/auth";
import { PasswordField, Button, ErrorBox, InfoBox } from "../src/components/ui";
import { colors, spacing } from "../src/theme";

export default function ChangePassword() {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = next.length > 0 && next.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== next;

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      await changePassword(current, next);
      setDone(true);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setError(errorMessage(err, "Changement impossible. Reessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.subtitle}>Vos autres appareils seront deconnectes et un e-mail de confirmation vous sera envoye.</Text>
      {done ? <InfoBox message="Mot de passe modifie." /> : null}
      <PasswordField label="Mot de passe actuel" value={current} onChangeText={setCurrent} autoComplete="current-password" editable={!loading} />
      <PasswordField
        label="Nouveau mot de passe"
        value={next}
        onChangeText={setNext}
        autoComplete="new-password"
        editable={!loading}
        error={tooShort ? `Encore ${MIN_PASSWORD_LENGTH - next.length} caractere(s) minimum.` : undefined}
        hint={`${MIN_PASSWORD_LENGTH} caracteres minimum.`}
      />
      <PasswordField
        label="Confirmer le nouveau mot de passe"
        value={confirm}
        onChangeText={setConfirm}
        autoComplete="new-password"
        editable={!loading}
        error={mismatch ? "Les mots de passe ne correspondent pas." : undefined}
      />
      <ErrorBox message={error} />
      <Button onPress={submit} loading={loading} disabled={!current || next.length < MIN_PASSWORD_LENGTH || confirm !== next}>
        Modifier le mot de passe
      </Button>
      <Button variant="ghost" onPress={() => router.back()}>
        Retour
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1 },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: spacing.lg },
});
