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
        <Stack.Screen name="login" options={{ title: "Connexion" }} />
        <Stack.Screen name="otp" options={{ title: "Code de verification" }} />
        <Stack.Screen name="register" options={{ title: "Inscription" }} />
        <Stack.Screen name="home" options={{ title: "Muti", headerBackVisible: false }} />
        <Stack.Screen name="lender" options={{ title: "Muti preteur", headerBackVisible: false }} />
        <Stack.Screen name="loan-request" options={{ title: "Demander un pret" }} />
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
