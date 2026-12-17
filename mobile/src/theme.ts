import type { TextStyle } from "react-native";

// Reprend la palette de branding/ (vert profond + or) utilisee sur le logo
// et le chat web.
export const colors = {
  primary: "#0B4F3F",
  primaryLight: "#12664F",
  accent: "#E8C15C",
  accentLight: "#F4D98A",
  background: "#F4F6F5",
  card: "#FFFFFF",
  text: "#1C1C1C",
  textMuted: "#6B6B6B",
  border: "#E2E2E2",
  danger: "#B3261E",
  success: "#1E7A3D",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

// Echelle typographique a trois tailles. Le gras 800 est reserve a display.
export const type = {
  display: { fontSize: 56, fontWeight: "800", letterSpacing: -1.5 },
  body: { fontSize: 16, fontWeight: "400" },
  label: { fontSize: 12, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8 },
} satisfies Record<"display" | "body" | "label", TextStyle>;
