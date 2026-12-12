import { useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { register, homeRouteFor, errorMessage, MIN_PASSWORD_LENGTH } from "../src/api/auth";
import { Field, PasswordField, Button, ErrorBox, LinkText } from "../src/components/ui";
import { HomeLink } from "../src/components/HomeLink";
import { colors, spacing } from "../src/theme";

type Role = "borrower" | "lender";

export default function Register() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("borrower");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit =
    firstName.trim() && lastName.trim() && email.trim() && phone.trim() && password.length >= MIN_PASSWORD_LENGTH && confirm === password;

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      const user = await register({
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        role,
      });
      router.replace(homeRouteFor(user));
    } catch (err) {
      setError(errorMessage(err, "Inscription impossible. Reessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <HomeLink />
      <Text style={styles.title}>Creer un compte</Text>
      <Text style={styles.subtitle}>Rejoignez Muti en quelques minutes.</Text>

      <Text style={styles.label}>Je souhaite</Text>
      <View style={styles.roleRow}>
        {(
          [
            ["borrower", "Emprunter"],
            ["lender", "Preter"],
          ] as const
        ).map(([value, label]) => (
          <Pressable
            key={value}
            style={[styles.roleOption, role === value && styles.roleOptionActive]}
            onPress={() => setRole(value)}
            disabled={loading}
          >
            <Text style={[styles.roleText, role === value && styles.roleTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.nameRow}>
        <View style={{ flex: 1 }}>
          <Field label="Prenom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" editable={!loading} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Nom" value={lastName} onChangeText={setLastName} autoComplete="family-name" editable={!loading} />
        </View>
      </View>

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
      <Field
        label="Numero de telephone"
        value={phone}
        onChangeText={setPhone}
        placeholder="+225 07 00 00 00 01"
        keyboardType="phone-pad"
        autoComplete="tel"
        hint="Utilise pour vous rappeler vos echeances par SMS."
        editable={!loading}
      />
      <PasswordField
        label="Mot de passe"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••••••"
        autoComplete="new-password"
        editable={!loading}
        error={tooShort ? `Encore ${MIN_PASSWORD_LENGTH - password.length} caractere(s) minimum.` : undefined}
        hint={`${MIN_PASSWORD_LENGTH} caracteres minimum.`}
      />
      <PasswordField
        label="Confirmer le mot de passe"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="••••••••••••"
        autoComplete="new-password"
        editable={!loading}
        error={mismatch ? "Les mots de passe ne correspondent pas." : undefined}
      />

      <ErrorBox message={error} />
      <Button onPress={submit} loading={loading} disabled={!canSubmit}>
        Creer mon compte
      </Button>

      <View style={styles.loginRow}>
        <Text style={styles.muted}>Deja inscrit ?</Text>
        <LinkText onPress={() => router.replace("/login")}>Se connecter</LinkText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1 },
  title: { fontSize: 24, fontWeight: "700", color: colors.primary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: spacing.lg, marginTop: spacing.xs },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: spacing.xs },
  roleRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
  roleOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    backgroundColor: colors.card,
  },
  roleOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  roleText: { fontWeight: "600", color: colors.text },
  roleTextActive: { color: "#fff" },
  nameRow: { flexDirection: "row", gap: spacing.sm },
  loginRow: { flexDirection: "row", justifyContent: "center", gap: spacing.xs, marginTop: spacing.lg },
  muted: { color: colors.textMuted, fontSize: 14 },
});
