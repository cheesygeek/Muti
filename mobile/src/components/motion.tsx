// Transitions soignees de l'app : selecteur a pastille glissante, bouton
// "maintenir pour confirmer" qui devient une barre de progression, squelettes
// de chargement et menu de compte qui s'ouvre depuis son bouton.
// Tout repose sur l'API Animated de React Native (aucune dependance en plus)
// et respecte le reglage "reduire les animations" du telephone.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, spacing, type as typeScale } from "../theme";

// Le pilote natif n'existe pas sur le web : Animated l'ignore avec un avertissement.
const NATIVE = Platform.OS !== "web";

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

// ---------------------------------------------------------------------------
// Pastille glissante (tap pill glide + squash)
// La pastille glisse vers l'option touchee ; pendant le trajet elle s'etire
// dans le sens du mouvement puis se tasse a l'arrivee, comme un interrupteur.
// ---------------------------------------------------------------------------
export function PillSelector<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex(([v]) => v === value));
  const x = useRef(new Animated.Value(index)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current || reduced) {
      first.current = false;
      x.setValue(index);
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: index, useNativeDriver: NATIVE, stiffness: 260, damping: 24, mass: 1 }),
      Animated.sequence([
        Animated.timing(stretch, { toValue: 1.18, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
        Animated.spring(stretch, { toValue: 1, useNativeDriver: NATIVE, stiffness: 380, damping: 14 }),
      ]),
    ]).start();
  }, [index, reduced]);

  const segment = width / options.length;
  // L'etirement horizontal s'accompagne d'un leger tassement vertical.
  const squashY = stretch.interpolate({ inputRange: [1, 1.18], outputRange: [1, 0.9] });

  return (
    <View
      style={pill.track}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - 8)}
      accessibilityRole="radiogroup"
    >
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            pill.thumb,
            {
              width: segment,
              transform: [
                { translateX: Animated.multiply(x, segment) },
                { scaleX: stretch },
                { scaleY: squashY },
              ],
            },
          ]}
        />
      ) : null}
      {options.map(([v, label]) => {
        const active = v === value;
        return (
          <Pressable
            key={v}
            style={pill.option}
            onPress={() => onChange(v)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, disabled }}
          >
            <Text style={[pill.label, active && pill.labelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const pill = StyleSheet.create({
  track: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 4,
    marginBottom: spacing.md,
  },
  thumb: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 9,
    backgroundColor: colors.primary,
  },
  option: { flex: 1, paddingVertical: 12, alignItems: "center" },
  label: { fontWeight: "600", color: colors.text },
  labelActive: { color: "#fff" },
});

// ---------------------------------------------------------------------------
// Bouton d'action : maintenir pour confirmer (hold) puis barre de progression
// pendant l'appel au serveur (button to progress).
// ---------------------------------------------------------------------------
type Tone = "accent" | "primary";

// hold : voile qui remplit le bouton pendant l'appui. track / fill / barFg :
// la barre de progression, assez claire pour garder le texte lisible.
const TONES: Record<Tone, { bg: string; fg: string; hold: string; track: string; fill: string; barFg: string }> = {
  accent: { bg: colors.accent, fg: colors.primary, hold: "rgba(11,79,63,0.2)", track: "#F7EBC4", fill: "#DDB043", barFg: colors.primary },
  primary: { bg: colors.primary, fg: "#fff", hold: "rgba(255,255,255,0.22)", track: "#DCE8E3", fill: colors.accent, barFg: colors.primary },
};

export function ActionButton({
  label,
  onPress,
  loading,
  disabled,
  hold,
  holdLabel = "Maintenez pour confirmer…",
  loadingLabel = "Ouverture de Wave…",
  holdMs = 1100,
  tone = "accent",
  size = "md",
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Exige un appui maintenu : pour les actions qui engagent de l'argent. */
  hold?: boolean;
  holdLabel?: string;
  loadingLabel?: string;
  holdMs?: number;
  tone?: Tone;
  /** lg : bouton principal des ecrans d'accueil (56 de haut, coins de 14). */
  size?: "md" | "lg";
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const t = TONES[tone];
  const [width, setWidth] = useState(0);
  const [holding, setHolding] = useState(false);
  const press = useRef(new Animated.Value(0)).current; // 0..1 remplissage de l'appui
  const morph = useRef(new Animated.Value(0)).current; // 0 bouton, 1 barre de progression
  const progress = useRef(new Animated.Value(0)).current; // 0..1 avancement simule
  const scale = useRef(new Animated.Value(1)).current;
  const holdAnim = useRef<Animated.CompositeAnimation | null>(null);
  const wasLoading = useRef(false);

  // Le bouton se resserre en barre fine pendant le chargement, et s'avance
  // vers 90 % sans jamais finir : la fin n'arrive qu'avec la reponse.
  useEffect(() => {
    if (loading) {
      wasLoading.current = true;
      press.setValue(0);
      progress.setValue(0);
      Animated.parallel([
        Animated.timing(morph, { toValue: 1, duration: reduced ? 0 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.timing(progress, { toValue: 0.9, duration: 4000, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ]).start();
    } else if (wasLoading.current) {
      wasLoading.current = false;
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: reduced ? 0 : 180, useNativeDriver: false }),
        Animated.timing(morph, { toValue: 0, duration: reduced ? 0 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ]).start(() => progress.setValue(0));
    }
  }, [loading, reduced]);

  const inactive = disabled || loading;

  function pressIn() {
    if (inactive) return;
    Animated.spring(scale, { toValue: 0.97, useNativeDriver: false, speed: 40, bounciness: 0 }).start();
    if (!hold) return;
    setHolding(true);
    holdAnim.current = Animated.timing(press, {
      toValue: 1,
      duration: holdMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    holdAnim.current.start(({ finished }) => {
      if (finished) {
        setHolding(false);
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.03, duration: 90, useNativeDriver: false }),
          Animated.spring(scale, { toValue: 1, useNativeDriver: false, speed: 30, bounciness: 8 }),
        ]).start();
        onPress();
      }
    });
  }

  function pressOut() {
    Animated.spring(scale, { toValue: 1, useNativeDriver: false, speed: 30, bounciness: 6 }).start();
    if (!hold) return;
    holdAnim.current?.stop();
    setHolding(false);
    // Relache trop tot : le remplissage se retire plus vite qu'il n'est venu.
    Animated.timing(press, { toValue: 0, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }

  const big = size === "lg";
  const height = morph.interpolate({ inputRange: [0, 1], outputRange: [big ? 56 : 48, 30] });
  const radius = morph.interpolate({ inputRange: [0, 1], outputRange: [big ? 14 : 10, 15] });
  const fillWidth = press.interpolate({ inputRange: [0, 1], outputRange: [0, width] });
  const progressWidth = progress.interpolate({ inputRange: [0, 1], outputRange: [0, width] });
  const labelOpacity = morph.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: "clamp" });
  const loadingOpacity = morph.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: "clamp" });
  const trackOpacity = morph;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPressIn={pressIn}
        onPressOut={pressOut}
        onPress={hold ? undefined : onPress}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hold ? "Maintenez le bouton appuye pour confirmer." : undefined}
        accessibilityState={{ disabled: !!disabled, busy: !!loading }}
        // Les lecteurs d'ecran ne peuvent pas maintenir : une activation suffit.
        accessibilityActions={hold ? [{ name: "activate" }] : undefined}
        onAccessibilityAction={hold ? () => !inactive && onPress() : undefined}
      >
        <Animated.View
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          style={[
            act.base,
            { height, borderRadius: radius, backgroundColor: t.bg },
            disabled && !loading && act.disabled,
          ]}
        >
          {/* Remplissage pendant l'appui maintenu */}
          <Animated.View style={[act.fill, { width: fillWidth, backgroundColor: t.hold }]} />
          {/* Barre de progression une fois le bouton replie */}
          <Animated.View style={[act.fill, { opacity: trackOpacity, backgroundColor: t.track, width: "100%" }]} />
          <Animated.View style={[act.fill, { width: progressWidth, backgroundColor: t.fill, opacity: trackOpacity }]} />
          <Animated.Text numberOfLines={1} style={[act.label, big && act.labelLg, { color: t.fg, opacity: labelOpacity }]}>
            {holding ? holdLabel : label}
          </Animated.Text>
          <Animated.View style={[act.loadingRow, { opacity: loadingOpacity }]} pointerEvents="none">
            <Text style={[act.loadingText, { color: t.barFg }]}>{loadingLabel}</Text>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const act = StyleSheet.create({
  base: { overflow: "hidden", alignItems: "center", justifyContent: "center", marginTop: spacing.md },
  disabled: { opacity: 0.4 },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  label: { fontWeight: "800", fontSize: 15, paddingHorizontal: spacing.md },
  labelLg: { ...typeScale.body, fontWeight: "600" },
  loadingRow: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  loadingText: { fontWeight: "700", fontSize: 12 },
});

// ---------------------------------------------------------------------------
// Squelettes de chargement et passage de relais (skeleton handoff)
// ---------------------------------------------------------------------------
export function SkeletonBlock({ style }: { style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduced]);
  return <Animated.View style={[skel.block, style, { opacity: pulse }]} />;
}

// Ecran squelette commun aux espaces emprunteur et preteur : il reprend la
// forme reelle (salutation, carte verte, section, cartes) pour que le contenu
// prenne sa place sans saut.
export function DashboardSkeleton() {
  return (
    <View style={skel.screen} accessibilityLabel="Chargement" accessibilityRole="progressbar">
      <View style={skel.hero}>
        <SkeletonBlock style={[skel.onDark, { width: 130, height: 16 }]} />
        <SkeletonBlock style={[skel.onDark, { width: "80%", height: 16, marginTop: 8 }]} />
        <SkeletonBlock style={[skel.onDark, { width: 110, height: 12, marginTop: spacing.lg }]} />
        <SkeletonBlock style={[skel.onDark, { width: 230, height: 56, marginTop: 8 }]} />
        <SkeletonBlock style={[skel.onDark, { width: "70%", height: 12, marginTop: 10 }]} />
        <SkeletonBlock style={[skel.onDark, { height: 56, marginTop: spacing.md, borderRadius: 14 }]} />
        <View style={skel.statsRow}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flex: 1 }}>
              <SkeletonBlock style={[skel.onDark, { width: "70%", height: 15 }]} />
              <SkeletonBlock style={[skel.onDark, { width: "50%", height: 10, marginTop: 6 }]} />
            </View>
          ))}
        </View>
      </View>
      <SkeletonBlock style={{ width: 120, height: 12, marginTop: spacing.lg, marginBottom: spacing.sm }} />
      {[0, 1].map((i) => (
        <View key={i} style={skel.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <SkeletonBlock style={{ width: 120, height: 20 }} />
            <SkeletonBlock style={{ width: 70, height: 22, borderRadius: 999 }} />
          </View>
          <SkeletonBlock style={{ width: "65%", height: 12, marginTop: 10 }} />
        </View>
      ))}
    </View>
  );
}

// Tant que `ready` est faux on montre le squelette ; quand les donnees
// arrivent, le squelette s'efface par-dessus pendant que le contenu monte
// legerement en fondu : les deux se croisent au lieu de se remplacer d'un coup.
export function SkeletonHandoff({ ready, skeleton, children }: { ready: boolean; skeleton: ReactNode; children: ReactNode }) {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(ready ? 1 : 0)).current;
  const [skeletonMounted, setSkeletonMounted] = useState(!ready);

  useEffect(() => {
    if (!ready) {
      t.setValue(0);
      setSkeletonMounted(true);
      return;
    }
    Animated.timing(t, {
      toValue: 1,
      duration: reduced ? 0 : 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    }).start(({ finished }) => finished && setSkeletonMounted(false));
  }, [ready, reduced]);

  const contentStyle = {
    opacity: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0, 1] }),
    transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
  };
  const skeletonStyle = {
    opacity: t.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: "clamp" }),
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {ready ? <Animated.View style={[{ flex: 1 }, contentStyle]}>{children}</Animated.View> : null}
      {skeletonMounted ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, skeletonStyle]}>
          {skeleton}
        </Animated.View>
      ) : null}
    </View>
  );
}

const skel = StyleSheet.create({
  screen: { flex: 1, padding: spacing.lg, backgroundColor: colors.background, overflow: "hidden" },
  block: { backgroundColor: "#E2E7E5", borderRadius: 6 },
  onDark: { backgroundColor: "rgba(255,255,255,0.16)" },
  hero: {
    backgroundColor: colors.primary,
    marginHorizontal: -spacing.lg,
    marginTop: -spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.18)",
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
});

// ---------------------------------------------------------------------------
// Menu de compte qui s'ouvre depuis son bouton (origin-aware menu)
// ---------------------------------------------------------------------------
export type MenuItem = { label: string; onPress: () => void; danger?: boolean };

const MENU_WIDTH = 220;

export function AccountMenu({ initials, items }: { initials: string; items: MenuItem[] }) {
  const reduced = useReducedMotion();
  const { width: screenW } = useWindowDimensions();
  const trigger = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const t = useRef(new Animated.Value(0)).current;

  function show() {
    trigger.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ x, y, w, h });
      setOpen(true);
      t.setValue(0);
      Animated.spring(t, { toValue: 1, useNativeDriver: NATIVE, stiffness: 420, damping: 30, mass: 0.9 }).start();
    });
  }

  function hide(then?: () => void) {
    Animated.timing(t, { toValue: 0, duration: reduced ? 0 : 140, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }).start(() => {
      setOpen(false);
      then?.();
    });
  }

  // Le menu se place du cote ou il y a de la place, et grandit depuis le coin
  // le plus proche du bouton : il semble sortir de l'avatar.
  const openLeft = anchor.x + anchor.w / 2 > screenW / 2;
  const left = openLeft ? anchor.x + anchor.w - MENU_WIDTH : anchor.x;
  const top = anchor.y + anchor.h + 6;
  const origin = `${openLeft ? "right" : "left"} top`;

  return (
    <>
      <Pressable
        ref={trigger}
        onPress={show}
        hitSlop={8}
        style={({ pressed }) => [menu.avatar, pressed && { transform: [{ scale: 0.92 }] }]}
        accessibilityRole="button"
        accessibilityLabel="Menu du compte"
      >
        <Text style={menu.avatarText}>{initials}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="none" onRequestClose={() => hide()}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => hide()} accessibilityLabel="Fermer le menu" />
        <Animated.View
          style={[
            menu.panel,
            {
              left: Math.max(8, left),
              top,
              opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
              transformOrigin: origin,
              transform: reduced
                ? []
                : [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
            },
          ]}
        >
          {items.map((item, i) => (
            <Pressable
              key={item.label}
              onPress={() => hide(item.onPress)}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                menu.item,
                i > 0 && menu.itemBorder,
                (pressed || hovered) && menu.itemPressed,
              ]}
              accessibilityRole="menuitem"
            >
              <Text style={[menu.itemText, item.danger && { color: colors.danger }]}>{item.label}</Text>
            </Pressable>
          ))}
        </Animated.View>
      </Modal>
    </>
  );
}

export function initialsOf(first?: string | null, last?: string | null, fallback?: string | null): string {
  const a = (first ?? "").trim()[0] ?? "";
  const b = (last ?? "").trim()[0] ?? "";
  const s = (a + b || (fallback ?? "").trim().slice(0, 2) || "?").toUpperCase();
  return s;
}

const menu = StyleSheet.create({
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Platform.OS === "web" ? spacing.md : 0,
  },
  avatarText: { color: colors.primary, fontWeight: "800", fontSize: 13 },
  panel: {
    position: "absolute",
    width: MENU_WIDTH,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  item: { paddingVertical: 13, paddingHorizontal: spacing.md },
  itemBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  itemPressed: { backgroundColor: colors.background },
  itemText: { fontSize: 15, color: colors.text, fontWeight: "600" },
});
