import { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { register, homeRouteFor, errorMessage, MIN_PASSWORD_LENGTH } from "../src/api/auth";
import { Field, PasswordField, Button, ErrorBox, LinkText } from "../src/components/ui";
import { AuthShell } from "../src/components/AuthShell";
import { PillSelector } from "../src/components/motion";
import { colors, spacing, type } from "../src/theme";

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
      setError(errorMessage(err, "Inscription impossible. Réessayez."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Créer un compte" homeLink>
      <Text style={styles.subtitle}>Rejoignez Muti en quelques minutes.</Text>

      <Text style={styles.label}>Je souhaite</Text>
      <PillSelector
        options={[
          ["borrower", "Emprunter"],
          ["lender", "Prêter"],
        ]}
        value={role}
        onChange={setRole}
        disabled={loading}
      />

      <View style={styles.nameRow}>
        <View style={{ flex: 1 }}>
          <Field label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" editable={!loading} />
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
        label="Numéro de téléphone"
        value={phone}
        onChangeText={setPhone}
        placeholder="+225 07 00 00 00 01"
        keyboardType="phone-pad"
        autoComplete="tel"
        hint="Utilisé pour vous rappeler vos échéances par SMS."
        editable={!loading}
      />
      <PasswordField
        label="Mot de passe"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••••••"
        autoComplete="new-password"
        editable={!loading}
        error={tooShort ? `Encore ${MIN_PASSWORD_LENGTH - password.length} caractère(s) minimum.` : undefined}
        hint={`${MIN_PASSWORD_LENGTH} caractères minimum.`}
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
        Créer mon compte
      </Button>

      <View style={styles.loginRow}>
        <Text style={styles.muted}>Déjà inscrit ?</Text>
        <LinkText onPress={() => router.replace("/login")}>Se connecter</LinkText>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  subtitle: { ...type.body, color: colors.textMuted, marginBottom: spacing.lg },
  label: { ...type.label, color: colors.textMuted, marginBottom: spacing.xs },
  nameRow: { flexDirection: "row", gap: spacing.sm },
  loginRow: { flexDirection: "row", justifyContent: "center", gap: spacing.xs, marginTop: spacing.lg },
  muted: { ...type.body, color: colors.textMuted },
});
