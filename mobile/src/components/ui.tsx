import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  type DimensionValue,
  type TextInputProps,
  type TextStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { colors, spacing, type } from "../theme";
import { useReducedMotion } from "./motion";

// Le pilote natif n'existe pas sur le web ; les retours haptiques non plus.
const NATIVE = Platform.OS !== "web";

// Montants sur une ligne, reduits plutot que coupes quand la police systeme
// est tres grande. Natif seulement : sur le web, adjustsFontSizeToFit n'existe
// pas et numberOfLines couperait le montant avec des points de suspension.
export const fitOneLine = NATIVE ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.5 } : {};

function tapFeedback() {
  if (NATIVE) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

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
        placeholderTextColor="#767676"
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
          placeholderTextColor="#767676"
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          {...props}
          style={[styles.input, styles.passwordInput, focus.focused && styles.inputFocused, props.style]}
          onFocus={focus.onFocus}
          onBlur={focus.onBlur}
        />
        <Pressable
          style={styles.toggle}
          onPress={() => setVisible((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        >
          <Text style={styles.toggleText}>{visible ? "Masquer" : "Afficher"}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

// primary : or plein, petit retour haptique au toucher.
// secondary (alias historique : ghost) : contour vert, fond transparent.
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
      onPress={() => {
        if (!secondary) tapFeedback();
        onPress();
      }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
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
    <Pressable onPress={onPress} accessibilityRole="link" style={styles.linkHit}>
      <Text style={styles.link}>{children}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Etats : vide, chargement, erreur
// ---------------------------------------------------------------------------

// Bloc gris qui pulse pendant le chargement ; immobile si "Reduire les animations".
export function Skeleton({ height, width = "100%", radius = 8 }: { height: number; width?: DimensionValue; radius?: number }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    if (reduced) {
      opacity.setValue(0.7);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(opacity, { toValue: 0.4, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduced]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height, width, borderRadius: radius, backgroundColor: colors.border, opacity }}
    />
  );
}

function StateLayout({
  icon,
  tone,
  title,
  text,
  actionLabel,
  onAction,
}: {
  icon: string;
  tone: "accent" | "danger";
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.state} accessibilityRole={tone === "danger" ? "alert" : undefined}>
      <View style={[styles.stateCircle, tone === "danger" && styles.stateCircleDanger]} importantForAccessibility="no">
        <Text style={[styles.stateIcon, tone === "danger" && { color: colors.danger }]} accessibilityElementsHidden>
          {icon}
        </Text>
      </View>
      <Text style={styles.stateTitle} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={styles.stateText}>{text}</Text> : null}
      {actionLabel && onAction ? (
        <View style={styles.stateAction}>
          <Button onPress={onAction}>{actionLabel}</Button>
        </View>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  text,
  actionLabel,
  onAction,
  icon = "✦",
}: {
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: string;
}) {
  return <StateLayout icon={icon} tone="accent" title={title} text={text} actionLabel={actionLabel} onAction={onAction} />;
}

export function ErrorState({ message, onRetry, title = "Chargement impossible" }: { message: string; onRetry: () => void; title?: string }) {
  return <StateLayout icon="!" tone="danger" title={title} text={message} actionLabel="Réessayer" onAction={onRetry} />;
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
  // Zone tactile de 44 px de haut, centree dans le champ de 52.
  toggle: { position: "absolute", right: spacing.sm, minHeight: 44, minWidth: 44, paddingHorizontal: spacing.sm, justifyContent: "center" },
  toggleText: { ...type.label, color: colors.primary },
  hint: { ...type.body, color: colors.textMuted, marginTop: spacing.xs },
  error: { ...type.body, color: colors.danger, marginTop: spacing.xs },

  // minHeight plutot que height : avec une grande police systeme, le libelle
  // passe sur deux lignes au lieu d'etre rogne.
  button: {
    minHeight: 56,
    paddingVertical: spacing.sm,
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
  linkHit: { minHeight: 44, justifyContent: "center" },

  state: { alignItems: "center", paddingVertical: spacing.xl, paddingHorizontal: spacing.md },
  stateCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.accentLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.lg,
  },
  stateCircleDanger: { backgroundColor: "#FDE7E5" },
  stateIcon: { ...type.display, color: colors.primary, lineHeight: 64 },
  // Exception a l'echelle : display ramene a 32 pour les titres d'etat.
  stateTitle: { ...type.display, fontSize: 32, letterSpacing: -0.8, color: colors.primary, textAlign: "center" },
  stateText: { ...type.body, color: colors.textMuted, textAlign: "center", marginTop: spacing.sm, maxWidth: 340 },
  stateAction: { alignSelf: "stretch", marginTop: spacing.lg },
});
