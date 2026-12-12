import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { apiPost } from "./api/client";

// Affiche aussi les notifications quand l'app est ouverte.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Demande l'autorisation, recupere le jeton Expo Push de l'appareil et le
// transmet au serveur. Sans effet sur le web (les notifications push n'y sont
// pas prises en charge ; l'alerte dans la page d'accueil prend le relais) et
// ne bloque jamais l'app en cas d'echec.
export async function registerForPush(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.MAX,
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.canAskAgain) {
      granted = (await Notifications.requestPermissionsAsync()).granted;
    }
    if (!granted) return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return; // renseigne par `eas init` ; sans lui, pas de push
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await apiPost("/api/mobile/push-token", { token, platform: Platform.OS });
  } catch (err) {
    console.warn("Enregistrement des notifications impossible :", err);
  }
}
