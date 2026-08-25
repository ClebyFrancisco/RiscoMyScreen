import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

type Props = {
  hidden: boolean;
  onToggle: () => void;
  onOpenSettings: () => void;
  statusLabel: string;
  connected: boolean;
};

export function Toolbar({ hidden, onToggle, onOpenSettings, statusLabel, connected }: Props) {
  if (hidden) {
    return (
      <Pressable style={styles.reveal} onPress={onToggle}>
        <Text style={styles.revealText}>Mostrar barra</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.bar}>
      <View style={styles.status}>
        <View style={[styles.dot, connected ? styles.on : styles.off]} />
        <Text style={styles.statusText}>{statusLabel}</Text>
      </View>
      <View style={styles.actions}>
        <Text style={styles.tool}>Caneta</Text>
        <Pressable onPress={onOpenSettings} hitSlop={8}>
          <Text style={styles.link}>Entrada</Text>
        </Pressable>
        <Pressable onPress={onToggle} hitSlop={8}>
          <Text style={styles.link}>Ocultar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.ink,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    zIndex: 20,
    elevation: 20,
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  statusText: {
    color: colors.paper,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  tool: {
    color: colors.amber,
    fontWeight: "700",
  },
  link: {
    color: colors.paper,
    opacity: 0.85,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  on: {
    backgroundColor: colors.success,
  },
  off: {
    backgroundColor: colors.amber,
  },
  reveal: {
    alignSelf: "center",
    marginBottom: 8,
    backgroundColor: "rgba(15,28,46,0.82)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  revealText: {
    color: colors.paper,
    fontSize: 12,
  },
});
