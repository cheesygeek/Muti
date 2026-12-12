import { useState, type ReactNode } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, type TextInputProps } from "react-native";
import { colors, spacing } from "../theme";

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} placeholderTextColor="#9A9A9A" {...props} />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

// Champ mot de passe avec bouton afficher / masquer.
export function PasswordField({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.passwordRow}>
        <TextInput
          style={[styles.input, styles.passwordInput]}
          placeholderTextColor="#9A9A9A"
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          {...props}
        />
        <Pressable style={styles.toggle} onPress={() => setVisible((v) => !v)} accessibilityLabel={visible ? "Masquer" : "Afficher"}>
          <Text style={styles.toggleText}>{visible ? "Masquer" : "Afficher"}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Button({
  children,
  onPress,
  loading,
  disabled,
  variant = "primary",
}: {
  children: ReactNode;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "ghost";
}) {
  const ghost = variant === "ghost";
  return (
    <Pressable
      style={[styles.button, ghost && styles.buttonGhost, (disabled || loading) && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator color={ghost ? colors.primary : "#fff"} />
      ) : (
        <Text style={[styles.buttonText, ghost && styles.buttonTextGhost]}>{children}</Text>
      )}
    </Pressable>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorBoxText}>{message}</Text>
    </View>
  );
}

export function InfoBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.infoBox}>
      <Text style={styles.infoBoxText}>{message}</Text>
    </View>
  );
}

export function LinkText({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={styles.link}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: spacing.xs },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: spacing.md,
    fontSize: 16,
    backgroundColor: colors.card,
    color: colors.text,
  },
  passwordRow: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 84 },
  toggle: { position: "absolute", right: spacing.md },
  toggleText: { color: colors.primary, fontWeight: "600", fontSize: 13 },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  error: { fontSize: 12, color: colors.danger, marginTop: spacing.xs },
  button: { backgroundColor: colors.primary, borderRadius: 10, padding: spacing.md, alignItems: "center", marginTop: spacing.sm },
  buttonGhost: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.primary },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  buttonTextGhost: { color: colors.primary },
  errorBox: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  errorBoxText: { color: colors.danger, fontSize: 13 },
  infoBox: { backgroundColor: "#E3F4E8", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  infoBoxText: { color: colors.success, fontSize: 13, fontWeight: "600" },
  link: { color: colors.primary, fontWeight: "600", fontSize: 14 },
});
