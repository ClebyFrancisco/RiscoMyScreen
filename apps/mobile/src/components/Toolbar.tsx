import { type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";
import {
  TOOLBAR_PLACEMENTS,
  type ToolbarPlacement,
} from "../settings/toolbarPlacement";

export type DrawingTool = "pen" | "select";

type Props = {
  hidden: boolean;
  onToggle: () => void;
  onOpenSettings: () => void;
  statusLabel: string;
  connected: boolean;
  tool: DrawingTool;
  onTool: (tool: DrawingTool) => void;
  color: string;
  onColor: (color: string) => void;
  palette: readonly string[];
  canEraseStroke: boolean;
  onEraseStroke: () => void;
  onErasePage: () => void;
  pageIndex: number;
  pageCount: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onNewPage: () => void;
  onSave: () => void;
  placement: ToolbarPlacement;
  onPlacement: (placement: ToolbarPlacement) => void;
  vertical?: boolean;
  padTop?: number;
  padBottom?: number;
  padLeft?: number;
  padRight?: number;
  dragHandle?: ReactNode;
};

export function Toolbar({
  hidden,
  onToggle,
  onOpenSettings,
  statusLabel,
  connected,
  tool,
  onTool,
  color,
  onColor,
  palette,
  canEraseStroke,
  onEraseStroke,
  onErasePage,
  pageIndex,
  pageCount,
  onPrevPage,
  onNextPage,
  onNewPage,
  onSave,
  placement,
  onPlacement,
  vertical = false,
  padTop = 0,
  padBottom = 0,
  padLeft = 0,
  padRight = 0,
  dragHandle,
}: Props) {
  if (hidden) {
    return (
      <Pressable
        style={[
          styles.reveal,
          {
            marginTop: padTop,
            marginBottom: padBottom,
            marginLeft: padLeft,
            marginRight: padRight,
          },
        ]}
        onPress={onToggle}
      >
        <Text style={styles.revealText}>Mostrar barra</Text>
      </Pressable>
    );
  }

  const pad = {
    paddingTop: 8 + padTop,
    paddingBottom: 8 + padBottom,
    paddingLeft: 12 + padLeft,
    paddingRight: 12 + padRight,
  };

  return (
    <View
      style={[
        styles.bar,
        vertical ? styles.barVertical : null,
        placement === "float" ? styles.barFloat : null,
        pad,
      ]}
    >
      {dragHandle}
      <View style={[styles.topRow, vertical ? styles.topRowVertical : null]}>
        <View style={styles.status}>
          <View style={[styles.dot, connected ? styles.on : styles.off]} />
          <Text style={styles.statusText} numberOfLines={1}>
            {statusLabel}
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable onPress={onOpenSettings} hitSlop={8}>
            <Text style={styles.link}>Entrada</Text>
          </Pressable>
          <Pressable onPress={onToggle} hitSlop={8}>
            <Text style={styles.link}>Ocultar</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        horizontal={!vertical}
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={vertical ? styles.paletteVertical : styles.palette}
      >
        {palette.map((swatch) => {
          const active = swatch.toLowerCase() === color.toLowerCase();
          return (
            <Pressable
              key={swatch}
              onPress={() => onColor(swatch)}
              style={[
                styles.swatch,
                { backgroundColor: swatch },
                swatch === "#FFFFFF" ? styles.swatchLight : null,
                active ? styles.swatchActive : null,
              ]}
            />
          );
        })}
      </ScrollView>

      <View style={[styles.tools, vertical ? styles.toolsVertical : null]}>
        <Pressable
          onPress={() => onTool("pen")}
          style={[styles.chip, tool === "pen" ? styles.chipOn : null]}
        >
          <Text style={[styles.chipText, tool === "pen" ? styles.chipTextOn : null]}>Caneta</Text>
        </Pressable>
        <Pressable
          onPress={() => onTool("select")}
          style={[styles.chip, tool === "select" ? styles.chipOn : null]}
        >
          <Text style={[styles.chipText, tool === "select" ? styles.chipTextOn : null]}>
            Selecionar
          </Text>
        </Pressable>
        <Pressable
          onPress={onEraseStroke}
          disabled={!canEraseStroke}
          style={[styles.chip, !canEraseStroke ? styles.chipDisabled : null]}
        >
          <Text style={[styles.chipText, !canEraseStroke ? styles.chipMuted : null]}>
            Apagar traço
          </Text>
        </Pressable>
        <Pressable onPress={onErasePage} style={styles.chip}>
          <Text style={styles.chipText}>Apagar página</Text>
        </Pressable>
        <View style={styles.pages}>
          <Pressable onPress={onPrevPage} disabled={pageIndex <= 0} hitSlop={8}>
            <Text style={[styles.pageNav, pageIndex <= 0 ? styles.chipMuted : null]}>‹</Text>
          </Pressable>
          <Text style={styles.pageLabel}>
            {pageIndex + 1}/{pageCount}
          </Text>
          <Pressable onPress={onNextPage} disabled={pageIndex >= pageCount - 1} hitSlop={8}>
            <Text style={[styles.pageNav, pageIndex >= pageCount - 1 ? styles.chipMuted : null]}>
              ›
            </Text>
          </Pressable>
          <Pressable onPress={onNewPage} hitSlop={8}>
            <Text style={styles.pageAdd}>+</Text>
          </Pressable>
        </View>
        <Pressable onPress={onSave} style={styles.chip}>
          <Text style={styles.chipText}>PNG</Text>
        </Pressable>
      </View>

      <View style={[styles.tools, vertical ? styles.toolsVertical : null]}>
        {TOOLBAR_PLACEMENTS.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => onPlacement(item.id)}
            style={[styles.chip, placement === item.id ? styles.chipOn : null]}
          >
            <Text style={[styles.chipText, placement === item.id ? styles.chipTextOn : null]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.ink,
    gap: 8,
    zIndex: 20,
    elevation: 20,
  },
  barVertical: {
    width: 196,
    maxWidth: 220,
    flexGrow: 1,
    alignSelf: "stretch",
  },
  barFloat: {
    borderRadius: 16,
    maxWidth: 440,
    elevation: 24,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  topRowVertical: {
    flexWrap: "wrap",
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
  link: {
    color: colors.paper,
    opacity: 0.85,
  },
  palette: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 2,
  },
  paletteVertical: {
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "transparent",
  },
  swatchLight: {
    borderColor: "rgba(255,255,255,0.35)",
  },
  swatchActive: {
    borderColor: colors.amber,
  },
  tools: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  toolsVertical: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  chipOn: {
    backgroundColor: colors.amber,
  },
  chipDisabled: {
    opacity: 0.4,
  },
  chipText: {
    color: colors.paper,
    fontWeight: "700",
    fontSize: 13,
    textAlign: "center",
  },
  chipTextOn: {
    color: colors.ink,
  },
  chipMuted: {
    opacity: 0.4,
  },
  pages: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 6,
  },
  pageNav: {
    color: colors.paper,
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 24,
  },
  pageLabel: {
    color: colors.paper,
    fontWeight: "700",
    minWidth: 36,
    textAlign: "center",
  },
  pageAdd: {
    color: colors.amber,
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 24,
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
    alignSelf: "flex-end",
    backgroundColor: "rgba(15,28,46,0.9)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    margin: 8,
  },
  revealText: {
    color: colors.paper,
    fontSize: 13,
    fontWeight: "700",
  },
});
