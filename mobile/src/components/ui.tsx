import { useState, type ReactNode } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, Platform, type TextInputProps, type TextStyle } from "react-native";
import { colors, spacing, type } from "../theme";

// Web : retire le contour de focus du navigateur (la bordure verte le remplace).
// "none" n'est pas dans les types de React Native, d'ou la conversion.
export const noWebOutline: TextStyle = Platform.OS === "web" ? ({ outlineStyle: "none" } as unknown as TextStyle) : {};

type FieldProps = TextInputProps & { label: string; hint?: string; error?: string };

// Bordure qui passe au vert au focus ; les onFocus / onBlur de l'ecran sont conserves.
function useFocusBorder(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return {
    focused,
    onFocus: (e: Parameters<NonNullable<TextInputProps["onFocus"]>>[0]) => {
      setFocused(true);
      props.onFocus?.(e);
    },
    onBlur: (e: Parameters<NonNullable<TextInputProps["onBlur"]>>[0]) => {
      setFocused(false);
      props.onBlur?.(e);
    },
  };
}

export function Field({ label, hint, error, ...props }: FieldProps) {
  const focus = useFocusBorder(props);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#9A9A9A"
        {...props}
        style={[styles.input, focus.focused && styles.inputFocused, props.style]}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

// Champ mot de passe avec bouton afficher / masquer.
export function PasswordField({ label, hint, error, ...props }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const focus = useFocusBorder(props);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.passwordRow}>
        <TextInput
          placeholderTextColor="#9A9A9A"
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          {...props}
          style={[styles.input, styles.passwordInput, focus.focused && styles.inputFocused, props.style]}
          onFocus={focus.onFocus}
          onBlur={focus.onBlur}
        />
        <Pressable style={styles.toggle} onPress={() => setVisible((v) => !v)} accessibilityLabel={visible ? "Masquer" : "Afficher"}>
          <Text style={styles.toggleText}>{visible ? "Masquer" : "Afficher"}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

// primary : or plein. secondary (alias historique : ghost) : contour vert, fond transparent.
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
  variant?: "primary" | "secondary" | "ghost";
}) {
  const secondary = variant !== "primary";
  return (
    <Pressable
      style={[styles.button, secondary && styles.buttonSecondary, (disabled || loading) && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <Text style={styles.buttonText}>{children}</Text>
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
  label: { ...type.label, color: colors.textMuted, marginBottom: spacing.xs },
  input: {
    ...type.body,
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    color: colors.text,
    ...noWebOutline,
  },
  inputFocused: { borderColor: colors.primary },
  passwordRow: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 96 },
  toggle: { position: "absolute", right: spacing.md },
  toggleText: { ...type.label, color: colors.primary },
  hint: { ...type.body, color: colors.textMuted, marginTop: spacing.xs },
  error: { ...type.body, color: colors.danger, marginTop: spacing.xs },

  button: {
    height: 56,
    borderRadius: 14,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    backgroundColor: colors.accent,
    marginTop: spacing.sm,
  },
  buttonSecondary: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.primary },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { ...type.body, fontWeight: "700", color: colors.primary },

  errorBox: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  errorBoxText: { ...type.body, color: colors.danger },
  infoBox: { backgroundColor: "#E3F4E8", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  infoBoxText: { ...type.body, color: colors.success },
  link: { ...type.body, color: colors.primary },
});
