import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import * as Network from "expo-network";
import { USER_ERRORS, WS_PORT, type DiscoveredHost } from "riscomyscreen-shared";
import { scanLan } from "../src/network/discovery";
import { colors } from "../src/theme";

export default function ConnectScreen() {
  const router = useRouter();
  const [hosts, setHosts] = useState<DiscoveredHost[]>([]);
  const [searching, setSearching] = useState(true);
  const [wifiConnected, setWifiConnected] = useState(true);
  const [localIp, setLocalIp] = useState<string | null>(null);
  const [manualIp, setManualIp] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function discover() {
    setSearching(true);
    setError(null);
    setHosts([]);
    try {
      const state = await Network.getNetworkStateAsync();
      const connected = Boolean(state.isConnected);
      setWifiConnected(connected);
      const ip = await Network.getIpAddressAsync().catch(() => "0.0.0.0");
      const usableIp = ip && ip !== "0.0.0.0" ? ip : null;
      setLocalIp(usableIp);
      const found = await scanLan({ localIp: usableIp });
      setHosts(found);
      if (found.length === 0) {
        setError(connected && usableIp ? USER_ERRORS.noHosts : USER_ERRORS.connectFailed);
      }
    } catch {
      setError(USER_ERRORS.connectFailed);
    } finally {
      setSearching(false);
    }
  }

  useEffect(() => {
    void discover();
  }, []);

  const isolationHint = useMemo(() => {
    return !searching && wifiConnected && localIp && hosts.length === 0
      ? USER_ERRORS.isolation
      : null;
  }, [searching, wifiConnected, localIp, hosts.length]);

  function connectTo(ip: string, port = WS_PORT) {
    router.push({
      pathname: "/drawing",
      params: { ip, port: String(port) },
    });
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.kicker}>Tablet como mesa digitalizadora</Text>
      <Text style={styles.title}>Procurando computadores...</Text>
      <Text style={styles.subtitle}>
        PC e tablet precisam estar no mesmo Wi-Fi. Internet pública não é necessária.
      </Text>

      {searching ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.amber} size="large" />
        </View>
      ) : null}

      {hosts.map((host) => (
        <View key={host.ip} style={styles.card}>
          <Text style={styles.hostName}>{host.deviceName}</Text>
          <Text style={styles.meta}>{host.os ?? "Windows"}</Text>
          <Text style={styles.meta}>{host.ip}</Text>
          <Pressable style={styles.button} onPress={() => connectTo(host.ip, host.port)}>
            <Text style={styles.buttonText}>Conectar</Text>
          </Pressable>
        </View>
      ))}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {isolationHint ? <Text style={styles.warn}>{isolationHint}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.hostName}>Conexão manual</Text>
        <TextInput
          value={manualIp}
          onChangeText={setManualIp}
          placeholder="192.168.1.20"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          keyboardType="numbers-and-punctuation"
          style={styles.input}
        />
        <Pressable
          style={styles.button}
          onPress={() => {
            const ip = manualIp.trim();
            if (ip) {
              connectTo(ip);
            }
          }}
        >
          <Text style={styles.buttonText}>Conectar por IP</Text>
        </Pressable>
      </View>

      <Pressable style={styles.ghost} onPress={() => void discover()}>
        <Text style={styles.ghostText}>Buscar novamente</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 14,
    backgroundColor: colors.ink,
    flexGrow: 1,
  },
  kicker: {
    color: colors.amber,
    textTransform: "uppercase",
    letterSpacing: 1.4,
    fontSize: 12,
    fontWeight: "700",
  },
  title: {
    color: colors.paper,
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.muted,
    lineHeight: 20,
  },
  center: {
    paddingVertical: 24,
  },
  card: {
    backgroundColor: colors.navy,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  hostName: {
    color: colors.paper,
    fontSize: 18,
    fontWeight: "700",
  },
  meta: {
    color: colors.muted,
  },
  button: {
    marginTop: 8,
    backgroundColor: colors.amber,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonText: {
    color: colors.ink,
    fontWeight: "800",
  },
  error: {
    color: colors.paper,
    lineHeight: 22,
  },
  warn: {
    color: colors.amber,
    lineHeight: 22,
  },
  input: {
    borderWidth: 1,
    borderColor: "rgba(244,241,234,0.18)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.paper,
  },
  ghost: {
    alignItems: "center",
    paddingVertical: 12,
  },
  ghostText: {
    color: colors.paper,
  },
});
