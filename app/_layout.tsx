import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors } from "../src/theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.ink }}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.ink },
            headerTintColor: colors.paper,
            headerTitleStyle: { fontWeight: "700" },
            contentStyle: { backgroundColor: colors.ink },
          }}
        >
          <Stack.Screen name="index" options={{ title: "RiscoMyScreen" }} />
          <Stack.Screen name="drawing" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: "Entrada" }} />
        </Stack>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
