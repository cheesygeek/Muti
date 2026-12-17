import { useState } from "react";
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { login, homeRouteFor, errorMessage } from "../src/api/auth";
import { Field, PasswordField, Button, ErrorBox, LinkText } from "../src/components/ui";
import { AuthShell } from "../src/components/AuthShell";
import { colors, spacing, type } from "../src/theme";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim() || !password) {
      setError("Entrez votre e-mail et votre mot de passe.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      router.replace(homeRouteFor(user));
    } catch (err) {
      setError(errorMessage(err, "Connexion impossible. Réessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <AuthShell title="Connexion" withHeader={false} homeLink>
        <Text style={styles.subtitle}>Bon retour sur Muti.</Text>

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
        <PasswordField
          label="Mot de passe"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••••••"
          autoComplete="current-password"
          editable={!loading}
          onSubmitEditing={submit}
        />
        <View style={styles.forgot}>
          <LinkText onPress={() => router.push("/forgot-password")}>Mot de passe oublié ?</LinkText>
        </View>

        <ErrorBox message={error} />
        <Button onPress={submit} loading={loading}>
          Se connecter
        </Button>

        <View style={styles.registerRow}>
          <Text style={styles.muted}>Pas encore de compte ?</Text>
          <LinkText onPress={() => router.push("/register")}>Créer un compte</LinkText>
        </View>
      </AuthShell>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  subtitle: { ...type.body, color: colors.textMuted, marginBottom: spacing.lg },
  forgot: { alignItems: "flex-end", marginBottom: spacing.sm },
  registerRow: { flexDirection: "row", justifyContent: "center", gap: spacing.xs, marginTop: spacing.lg },
  muted: { ...type.body, color: colors.textMuted },
});
