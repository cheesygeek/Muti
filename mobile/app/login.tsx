import { useState } from "react";
import { View, Text, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { login, homeRouteFor, errorMessage } from "../src/api/auth";
import { Field, PasswordField, Button, ErrorBox, LinkText } from "../src/components/ui";
import { HomeLink } from "../src/components/HomeLink";
import { colors, spacing } from "../src/theme";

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
      setError(errorMessage(err, "Connexion impossible. Reessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <HomeLink />
        <Text style={styles.brand}>Muti</Text>
        <Text style={styles.title}>Connexion</Text>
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
          <LinkText onPress={() => router.push("/forgot-password")}>Mot de passe oublie ?</LinkText>
        </View>

        <ErrorBox message={error} />
        <Button onPress={submit} loading={loading}>
          Se connecter
        </Button>

        <View style={styles.registerRow}>
          <Text style={styles.muted}>Pas encore de compte ?</Text>
          <LinkText onPress={() => router.push("/register")}>Creer un compte</LinkText>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: spacing.lg, justifyContent: "center", backgroundColor: colors.background },
  brand: { fontSize: 32, fontWeight: "800", color: colors.primary, marginBottom: spacing.lg },
  title: { fontSize: 24, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: spacing.lg, marginTop: spacing.xs },
  forgot: { alignItems: "flex-end", marginBottom: spacing.sm },
  registerRow: { flexDirection: "row", justifyContent: "center", gap: spacing.xs, marginTop: spacing.lg },
  muted: { color: colors.textMuted, fontSize: 14 },
});
