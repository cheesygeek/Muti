import { Linking, Platform } from "react-native";

// Ouvre la page de paiement Wave. Wave impose que ce soit le navigateur de
// l'utilisateur (pas une vue integree) : sur le web on quitte la page, sur
// iOS/Android on ouvre le navigateur du telephone (ou l'app Wave).
export function openCheckout(url: string): void {
  if (Platform.OS === "web") window.location.assign(url);
  else Linking.openURL(url);
}
