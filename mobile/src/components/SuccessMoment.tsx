import { useEffect, useRef } from "react";
import { Modal, View, Text, StyleSheet, Animated, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { colors, spacing, type } from "../theme";
import { Button, fitOneLine } from "./ui";
import { useReducedMotion } from "./motion";

const NATIVE = Platform.OS !== "web";

// Moment cle (pret finance, remboursement confirme, demande envoyee) :
// ecran vert plein, coche doree qui apparait d'un ressort, montant en grand.
// Sans animation si "Reduire les animations" est active.
export function SuccessMoment({
  visible,
  title,
  amount,
  caption,
  onContinue,
}: {
  visible: boolean;
  title: string;
  amount: number;
  caption?: string;
  onContinue: () => void;
}) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      scale.setValue(0);
      return;
    }
    if (NATIVE) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (reduced) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: NATIVE }).start();
  }, [visible, reduced]);

  const amountText = amount.toLocaleString("fr-FR");
  return (
    <Modal visible={visible} animationType={reduced ? "none" : "fade"} onRequestClose={onContinue} statusBarTranslucent>
      <View style={styles.screen} accessibilityViewIsModal>
        <View style={styles.center}>
          <Animated.View style={[styles.check, { transform: [{ scale }] }]} importantForAccessibility="no">
            <Text style={styles.checkGlyph} accessibilityElementsHidden>
              ✓
            </Text>
          </Animated.View>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <View style={styles.amountRow} accessible accessibilityLabel={`${amountText} francs CFA`}>
            <Text style={styles.amount} {...fitOneLine}>
              {amountText}
            </Text>
            <Text style={styles.currency}>XOF</Text>
          </View>
          {caption ? <Text style={styles.caption}>{caption}</Text> : null}
        </View>
        <Button onPress={onContinue}>Continuer</Button>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.primary, padding: spacing.lg, paddingBottom: spacing.xl },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  check: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.lg,
  },
  checkGlyph: { ...type.display, color: colors.primary, lineHeight: 64 },
  title: { ...type.label, color: colors.accent, textAlign: "center" },
  amountRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", marginTop: spacing.sm, maxWidth: "100%" },
  amount: { ...type.display, color: "#fff", flexShrink: 1 },
  currency: { ...type.label, color: colors.accent, marginLeft: spacing.sm },
  caption: { ...type.body, color: "rgba(255,255,255,0.85)", textAlign: "center", marginTop: spacing.md, maxWidth: 320 },
});
