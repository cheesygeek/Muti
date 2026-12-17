import { View, Platform, StyleSheet } from "react-native";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { colors } from "../src/theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {/* Sur le web, on garde une colonne de la largeur d'un telephone, centree. */}
      <View style={styles.shell}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "600" },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: "Connexion", headerShown: false }} />
        <Stack.Screen name="register" options={{ title: "Inscription" }} />
        <Stack.Screen name="forgot-password" options={{ title: "Mot de passe oublié" }} />
        <Stack.Screen name="reset-password" options={{ title: "Nouveau mot de passe" }} />
        <Stack.Screen name="verify-email" options={{ title: "Adresse e-mail" }} />
        <Stack.Screen name="kyc" options={{ title: "Vérification d'identité", headerBackVisible: false }} />
        <Stack.Screen name="change-password" options={{ title: "Mot de passe" }} />
        <Stack.Screen name="home" options={{ title: "Muti", headerBackVisible: false }} />
        <Stack.Screen name="lender" options={{ title: "Muti prêteur", headerBackVisible: false }} />
        <Stack.Screen name="payment-return" options={{ headerShown: false }} />
        <Stack.Screen name="loan-request" options={{ title: "Demander un prêt" }} />
      </Stack>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    width: "100%",
    maxWidth: Platform.OS === "web" ? 560 : undefined,
    alignSelf: "center",
    backgroundColor: colors.background,
  },
});
