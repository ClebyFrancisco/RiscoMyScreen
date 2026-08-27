import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Canvas,
  Fill,
  Image as SkiaImage,
  Path,
  Rect,
  Skia,
  type SkImage,
} from "@shopify/react-native-skia";
import * as Device from "expo-device";
import {
  DEFAULT_PAGE_ID,
  DEFAULT_STROKE_COLOR,
  DEFAULT_STROKE_WIDTH,
  SELECTION_COLOR,
  SELECTION_HANDLE_SIZE,
  STROKE_PALETTE,
  containRect,
  handleRects,
  hitTestHandle,
  nextPageId,
  pickNearestStroke,
  pointerToNormalized,
  pointInRect,
  resizeBoundsFromHandle,
  strokeBounds,
  strokeWidthToPixels,
  transformStrokePoints,
  translateStrokePoints,
  type HandleCorner,
  type PointerMessage,
  type PointerType,
} from "riscomyscreen-shared";
import { Toolbar, type DrawingTool } from "../src/components/Toolbar";
import { DesktopClient } from "../src/network/client";
import { getInputMode } from "../src/settings/inputMode";
import {
  getToolbarFloat,
  getToolbarPlacement,
  setToolbarFloat,
  setToolbarPlacement,
  type ToolbarPlacement,
} from "../src/settings/toolbarPlacement";
import { colors } from "../src/theme";

type LocalStroke = {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
};

type SelectGesture =
  | { kind: "none" }
  | {
      kind: "move";
      strokeId: string;
      startPoints: LocalStroke["points"];
      startX: number;
      startY: number;
    }
  | {
      kind: "resize";
      strokeId: string;
      startPoints: LocalStroke["points"];
      startBounds: NonNullable<ReturnType<typeof strokeBounds>>;
      corner: HandleCorner;
    };

function mapPointerType(value?: string | number): PointerType {
  if (value === "stylus" || value === 2) {
    return "pen";
  }
  if (value === "touch" || value === 0) {
    return "touch";
  }
  if (value === "mouse" || value === 1) {
    return "mouse";
  }
  return "unknown";
}

function isPointerAllowed(pointerType: PointerType): boolean {
  const mode = getInputMode();
  if (mode === "both") {
    return true;
  }
  if (mode === "pen") {
    return pointerType === "pen" || pointerType === "unknown";
  }
  return pointerType === "touch" || pointerType === "unknown" || pointerType === "mouse";
}

function decodeJpegBase64(base64: string): SkImage | null {
  try {
    const data = Skia.Data.fromBase64(base64);
    return Skia.Image.MakeImageFromEncoded(data);
  } catch {
    return null;
  }
}

function clonePoints(points: LocalStroke["points"]): LocalStroke["points"] {
  return points.map((point) => ({ x: point.x, y: point.y }));
}

export default function DrawingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ip?: string; port?: string }>();
  const ip = params.ip ?? "";
  const port = Number(params.port ?? 45678);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected" | "reconnecting">(
    "connecting",
  );
  const [frameImage, setFrameImage] = useState<SkImage | null>(null);
  const [aspect, setAspect] = useState(16 / 9);
  const [stage, setStage] = useState({ width: windowWidth, height: 400 });
  const [pageOrder, setPageOrder] = useState<string[]>([DEFAULT_PAGE_ID]);
  const [currentPageId, setCurrentPageId] = useState(DEFAULT_PAGE_ID);
  const [pages, setPages] = useState<Record<string, LocalStroke[]>>({
    [DEFAULT_PAGE_ID]: [],
  });
  const [tool, setTool] = useState<DrawingTool>("pen");
  const [color, setColor] = useState(DEFAULT_STROKE_COLOR);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [hiddenToolbar, setHiddenToolbar] = useState(false);
  const [placement, setPlacement] = useState<ToolbarPlacement>(getToolbarPlacement);
  const [floatPos, setFloatPos] = useState(getToolbarFloat);
  const [notice, setNotice] = useState<string | null>(null);

  const clientRef = useRef<DesktopClient | null>(null);
  const activeRef = useRef<LocalStroke | null>(null);
  const frameRef = useRef<SkImage | null>(null);
  const toolRef = useRef(tool);
  const colorRef = useRef(color);
  const pageIdRef = useRef(currentPageId);
  const pagesRef = useRef(pages);
  const selectedRef = useRef(selectedStrokeId);
  const selectGestureRef = useRef<SelectGesture>({ kind: "none" });
  const floatPosRef = useRef(floatPos);
  const floatStartRef = useRef(floatPos);

  toolRef.current = tool;
  colorRef.current = color;
  pageIdRef.current = currentPageId;
  pagesRef.current = pages;
  selectedRef.current = selectedStrokeId;
  floatPosRef.current = floatPos;

  const contentRect = useMemo(
    () => containRect(stage.width, stage.height, aspect),
    [stage, aspect],
  );
  const strokes = pages[currentPageId] ?? [];
  const selectedStroke = strokes.find((stroke) => stroke.id === selectedStrokeId) ?? null;
  const selectedBounds = selectedStroke
    ? strokeBounds(selectedStroke.points, selectedStroke.width)
    : null;
  const pageIndex = Math.max(0, pageOrder.indexOf(currentPageId));

  useEffect(() => {
    if (!ip) {
      return;
    }
    const client = new DesktopClient(ip, port, Device.deviceName ?? "Tablet", {
      onStatus: setStatus,
      onFrame: (frame) => {
        const next = decodeJpegBase64(frame.jpegBase64);
        if (!next) {
          setNotice("Quadro da tela inválido.");
          return;
        }
        const previous = frameRef.current;
        frameRef.current = next;
        setFrameImage(next);
        if (frame.height > 0) {
          setAspect(frame.width / frame.height);
        }
        requestAnimationFrame(() => {
          previous?.dispose();
        });
      },
      onMessage: (message) => {
        if (message.type === "screen_info") {
          setAspect(message.aspectRatio);
        }
        if (message.type === "error") {
          setNotice(message.message);
        }
        if (message.type === "saved") {
          setNotice(`Salvo em ${message.path}`);
        }
        if (message.type === "disconnect") {
          setNotice("O computador encerrou a sessão.");
        }
      },
      onError: setNotice,
    });
    clientRef.current = client;
    client.connect();
    return () => {
      client.disconnect();
      clientRef.current = null;
      frameRef.current?.dispose();
      frameRef.current = null;
      setFrameImage(null);
    };
  }, [ip, port]);

  function updatePageStrokes(
    pageId: string,
    updater: (current: LocalStroke[]) => LocalStroke[],
  ) {
    setPages((current) => ({
      ...current,
      [pageId]: updater(current[pageId] ?? []),
    }));
  }

  function emit(
    partial: Omit<PointerMessage, "pageId" | "color" | "width" | "tool" | "timestamp"> & {
      type: PointerMessage["type"];
    },
  ) {
    const message: PointerMessage = {
      type: partial.type,
      pageId: pageIdRef.current,
      strokeId: partial.strokeId,
      x: partial.x,
      y: partial.y,
      timestamp: Date.now(),
      color: colorRef.current,
      width: DEFAULT_STROKE_WIDTH,
      tool: "pen",
      pointerType: partial.pointerType,
    };
    clientRef.current?.sendPointer(message);
  }

  function emitSelect(strokeId: string | null, pageId = pageIdRef.current) {
    clientRef.current?.sendJson({
      type: "select",
      pageId,
      strokeId,
    });
  }

  function emitStrokeUpdate(stroke: LocalStroke, pageId = pageIdRef.current) {
    clientRef.current?.sendJson({
      type: "stroke",
      pageId,
      strokeId: stroke.id,
      color: stroke.color,
      width: stroke.width,
      points: stroke.points,
    });
  }

  function applyStrokePoints(strokeId: string, points: LocalStroke["points"]) {
    const pageId = pageIdRef.current;
    const existing = (pagesRef.current[pageId] ?? []).find((item) => item.id === strokeId);
    if (!existing) {
      return;
    }
    const next = { ...existing, points };
    updatePageStrokes(pageId, (current) =>
      current.map((stroke) => (stroke.id === strokeId ? next : stroke)),
    );
    emitStrokeUpdate(next, pageId);
  }

  function down(x: number, y: number, pointerType: PointerType) {
    if (!isPointerAllowed(pointerType)) {
      return;
    }
    const point = pointerToNormalized(x, y, contentRect);
    if (!point) {
      return;
    }
    const stroke: LocalStroke = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      color: colorRef.current,
      width: DEFAULT_STROKE_WIDTH,
      points: [point],
    };
    activeRef.current = stroke;
    updatePageStrokes(pageIdRef.current, (current) => [...current, stroke]);
    emit({ type: "pointer_down", strokeId: stroke.id, x: point.x, y: point.y, pointerType });
  }

  function move(x: number, y: number) {
    const active = activeRef.current;
    if (!active) {
      return;
    }
    const point = pointerToNormalized(x, y, contentRect);
    if (!point) {
      return;
    }
    active.points.push(point);
    updatePageStrokes(pageIdRef.current, (current) =>
      current.map((stroke) =>
        stroke.id === active.id ? { ...stroke, points: [...active.points] } : stroke,
      ),
    );
    emit({ type: "pointer_move", strokeId: active.id, x: point.x, y: point.y });
  }

  function up(x: number, y: number) {
    const active = activeRef.current;
    if (!active) {
      return;
    }
    const point = pointerToNormalized(x, y, contentRect) ?? active.points.at(-1);
    activeRef.current = null;
    if (!point) {
      return;
    }
    emit({ type: "pointer_up", strokeId: active.id, x: point.x, y: point.y });
  }

  function selectStroke(strokeId: string | null) {
    setSelectedStrokeId(strokeId);
    selectedRef.current = strokeId;
    emitSelect(strokeId);
  }

  function beginSelect(x: number, y: number, pointerType: PointerType) {
    if (!isPointerAllowed(pointerType)) {
      selectGestureRef.current = { kind: "none" };
      return;
    }
    const point = pointerToNormalized(x, y, contentRect);
    if (!point) {
      selectGestureRef.current = { kind: "none" };
      return;
    }
    const pageStrokes = pagesRef.current[pageIdRef.current] ?? [];
    const selected = pageStrokes.find((stroke) => stroke.id === selectedRef.current) ?? null;
    const bounds = selected ? strokeBounds(selected.points, selected.width) : null;
    if (selected && bounds) {
      const corner = hitTestHandle(point, bounds, SELECTION_HANDLE_SIZE);
      if (corner) {
        selectGestureRef.current = {
          kind: "resize",
          strokeId: selected.id,
          startPoints: clonePoints(selected.points),
          startBounds: bounds,
          corner,
        };
        return;
      }
    }
    const hit = pickNearestStroke(point, pageStrokes);
    if (hit) {
      selectStroke(hit.id);
      selectGestureRef.current = {
        kind: "move",
        strokeId: hit.id,
        startPoints: clonePoints(hit.points),
        startX: point.x,
        startY: point.y,
      };
      return;
    }
    if (selected && bounds && pointInRect(point.x, point.y, bounds)) {
      selectGestureRef.current = {
        kind: "move",
        strokeId: selected.id,
        startPoints: clonePoints(selected.points),
        startX: point.x,
        startY: point.y,
      };
      return;
    }
    selectStroke(null);
    selectGestureRef.current = { kind: "none" };
  }

  function changeSelect(x: number, y: number) {
    const gesture = selectGestureRef.current;
    if (gesture.kind === "none") {
      return;
    }
    const point = pointerToNormalized(x, y, contentRect);
    if (!point) {
      return;
    }
    if (gesture.kind === "move") {
      applyStrokePoints(
        gesture.strokeId,
        translateStrokePoints(gesture.startPoints, point.x - gesture.startX, point.y - gesture.startY),
      );
      return;
    }
    const nextBounds = resizeBoundsFromHandle(gesture.startBounds, gesture.corner, point);
    applyStrokePoints(
      gesture.strokeId,
      transformStrokePoints(gesture.startPoints, gesture.startBounds, nextBounds),
    );
  }

  function chooseTool(next: DrawingTool) {
    setTool(next);
    if (next === "pen" && selectedRef.current) {
      selectStroke(null);
    }
  }

  function goToPage(pageId: string) {
    if (pageId === pageIdRef.current) {
      return;
    }
    setCurrentPageId(pageId);
    pageIdRef.current = pageId;
    setSelectedStrokeId(null);
    selectedRef.current = null;
    clientRef.current?.sendJson({ type: "change_page", pageId });
    emitSelect(null, pageId);
  }

  function addPage() {
    const pageId = nextPageId(pageOrder);
    setPageOrder((current) => [...current, pageId]);
    setPages((current) => ({ ...current, [pageId]: [] }));
    setCurrentPageId(pageId);
    pageIdRef.current = pageId;
    setSelectedStrokeId(null);
    selectedRef.current = null;
    clientRef.current?.sendJson({ type: "new_page", pageId });
  }

  function eraseSelectedStroke() {
    const strokeId = selectedRef.current;
    if (!strokeId) {
      return;
    }
    const pageId = pageIdRef.current;
    updatePageStrokes(pageId, (current) => current.filter((stroke) => stroke.id !== strokeId));
    selectStroke(null);
    clientRef.current?.sendJson({ type: "erase", pageId, strokeId });
  }

  function erasePage() {
    Alert.alert("Apagar página", "Apagar todos os desenhos desta página?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () => {
          const pageId = pageIdRef.current;
          updatePageStrokes(pageId, () => []);
          selectStroke(null);
          clientRef.current?.sendJson({ type: "clear", pageId });
        },
      },
    ]);
  }

  function savePng() {
    if (status !== "connected") {
      setNotice("Conecte-se ao computador para salvar o PNG.");
      return;
    }
    clientRef.current?.sendJson({ type: "save", pageId: pageIdRef.current });
  }

  function choosePlacement(next: ToolbarPlacement) {
    setPlacement(next);
    setToolbarPlacement(next);
    if (next === "float") {
      const pos = {
        x: Math.max(insets.left + 8, floatPosRef.current.x),
        y: Math.max(insets.top + 8, floatPosRef.current.y),
      };
      setFloatPos(pos);
      setToolbarFloat(pos);
    }
  }

  const dragToolbar = Gesture.Pan()
    .runOnJS(true)
    .minDistance(8)
    .onBegin(() => {
      floatStartRef.current = { ...floatPosRef.current };
    })
    .onChange((event) => {
      const next = {
        x: Math.max(
          insets.left,
          Math.min(floatStartRef.current.x + event.translationX, windowWidth - 88),
        ),
        y: Math.max(
          insets.top,
          Math.min(floatStartRef.current.y + event.translationY, windowHeight - 88),
        ),
      };
      floatPosRef.current = next;
      setFloatPos(next);
      setToolbarFloat(next);
    });

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((event) => {
      if (toolRef.current === "select") {
        beginSelect(event.x, event.y, mapPointerType(event.pointerType));
        return;
      }
      if (selectedRef.current) {
        selectStroke(null);
      }
      down(event.x, event.y, mapPointerType(event.pointerType));
    })
    .onChange((event) => {
      if (toolRef.current === "select") {
        changeSelect(event.x, event.y);
        return;
      }
      move(event.x, event.y);
    })
    .onFinalize((event) => {
      if (toolRef.current === "select") {
        selectGestureRef.current = { kind: "none" };
        return;
      }
      up(event.x, event.y);
    });

  const statusLabel =
    status === "connected"
      ? "Conectado"
      : status === "reconnecting"
        ? "Tentando reconectar..."
        : status === "connecting"
          ? "Conectando..."
          : "Desconectado";

  const pixelHandles = selectedBounds
    ? handleRects(selectedBounds, SELECTION_HANDLE_SIZE)
    : null;

  const vertical = placement === "left" || placement === "right";
  const toolbarPads = {
    padTop: placement === "top" || vertical ? insets.top : 0,
    padBottom: placement === "bottom" || vertical ? insets.bottom : 0,
    padLeft: placement === "left" ? insets.left : 0,
    padRight: placement === "right" ? insets.right : 0,
  };
  if (hiddenToolbar) {
    if (placement === "bottom") {
      toolbarPads.padBottom = insets.bottom + 8;
      toolbarPads.padRight = 8;
    } else if (placement === "top") {
      toolbarPads.padTop = insets.top + 8;
      toolbarPads.padRight = 8;
    }
  }

  const toolbar = (
    <Toolbar
      hidden={hiddenToolbar}
      onToggle={() => setHiddenToolbar((value) => !value)}
      onOpenSettings={() => router.push("/settings")}
      statusLabel={statusLabel}
      connected={status === "connected"}
      tool={tool}
      onTool={chooseTool}
      color={color}
      onColor={setColor}
      palette={STROKE_PALETTE}
      canEraseStroke={Boolean(selectedStroke)}
      onEraseStroke={eraseSelectedStroke}
      onErasePage={erasePage}
      pageIndex={pageIndex}
      pageCount={pageOrder.length}
      onPrevPage={() => {
        if (pageIndex > 0) {
          goToPage(pageOrder[pageIndex - 1] ?? DEFAULT_PAGE_ID);
        }
      }}
      onNextPage={() => {
        if (pageIndex < pageOrder.length - 1) {
          goToPage(pageOrder[pageIndex + 1] ?? DEFAULT_PAGE_ID);
        }
      }}
      onNewPage={addPage}
      onSave={savePng}
      placement={placement}
      onPlacement={choosePlacement}
      vertical={vertical}
      padTop={toolbarPads.padTop}
      padBottom={toolbarPads.padBottom}
      padLeft={toolbarPads.padLeft}
      padRight={toolbarPads.padRight}
      dragHandle={
        placement === "float" && !hiddenToolbar ? (
          <View style={styles.drag}>
            <Text style={styles.dragText}>Arrastar</Text>
          </View>
        ) : undefined
      }
    />
  );

  const stageView = (
    <View
      style={styles.stage}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setStage({ width, height });
      }}
    >
      <GestureDetector gesture={pan}>
        <Canvas style={styles.canvas} opaque>
          <Fill color="black" />
          {frameImage ? (
            <SkiaImage
              image={frameImage}
              x={contentRect.x}
              y={contentRect.y}
              width={contentRect.width}
              height={contentRect.height}
              fit="fill"
            />
          ) : null}
          {strokes.map((stroke) => {
            const path = Skia.Path.Make();
            stroke.points.forEach((point, index) => {
              const px = contentRect.x + point.x * contentRect.width;
              const py = contentRect.y + point.y * contentRect.height;
              if (index === 0) {
                path.moveTo(px, py);
              } else {
                path.lineTo(px, py);
              }
            });
            return (
              <Path
                key={stroke.id}
                path={path}
                color={stroke.color}
                style="stroke"
                strokeWidth={strokeWidthToPixels(
                  stroke.width,
                  contentRect.width,
                  contentRect.height,
                )}
                strokeCap="round"
                strokeJoin="round"
              />
            );
          })}
          {selectedBounds ? (
            <Rect
              x={contentRect.x + selectedBounds.x * contentRect.width}
              y={contentRect.y + selectedBounds.y * contentRect.height}
              width={selectedBounds.width * contentRect.width}
              height={selectedBounds.height * contentRect.height}
              color={SELECTION_COLOR}
              style="stroke"
              strokeWidth={2}
            />
          ) : null}
          {pixelHandles
            ? (["nw", "ne", "sw", "se"] as HandleCorner[]).map((corner) => {
                const handle = pixelHandles[corner];
                return (
                  <Rect
                    key={corner}
                    x={contentRect.x + handle.x * contentRect.width}
                    y={contentRect.y + handle.y * contentRect.height}
                    width={handle.width * contentRect.width}
                    height={handle.height * contentRect.height}
                    color={SELECTION_COLOR}
                  />
                );
              })
            : null}
        </Canvas>
      </GestureDetector>
      {!frameImage ? (
        <View style={styles.placeholder} pointerEvents="none">
          <Text style={styles.placeholderText}>
            {status === "connected"
              ? "Aguardando a tela do computador..."
              : statusLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const floatingToolbar = (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
    >
      <GestureDetector gesture={dragToolbar}>
        <View
          style={[
            styles.floatWrap,
            {
              left: floatPos.x,
              top: floatPos.y,
              maxWidth: Math.min(440, windowWidth - insets.left - insets.right - 16),
            },
          ]}
        >
          {toolbar}
        </View>
      </GestureDetector>
    </View>
  );

  return (
    <View
      style={[
        styles.safe,
        vertical ? styles.safeRow : null,
        placement === "right" ? styles.safeRowReverse : null,
      ]}
    >
      {placement === "top" || placement === "left" ? (
        <View style={styles.toolbarWrap} pointerEvents="box-none">
          {toolbar}
        </View>
      ) : null}
      {stageView}
      {notice ? (
        <Text
          pointerEvents="none"
          style={[
            styles.notice,
            placement === "bottom" && !hiddenToolbar
              ? { top: insets.top + 8 }
              : { bottom: insets.bottom + 12 },
          ]}
        >
          {notice}
        </Text>
      ) : null}
      {placement === "bottom" || placement === "right" ? (
        <View style={styles.toolbarWrap} pointerEvents="box-none">
          {toolbar}
        </View>
      ) : null}
      {placement === "float" ? floatingToolbar : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#000",
  },
  safeRow: {
    flexDirection: "row",
  },
  safeRowReverse: {
    flexDirection: "row-reverse",
  },
  stage: {
    flex: 1,
    backgroundColor: "#000",
  },
  canvas: {
    flex: 1,
  },
  toolbarWrap: {
    zIndex: 20,
    elevation: 20,
  },
  floatWrap: {
    position: "absolute",
    zIndex: 40,
    elevation: 40,
  },
  drag: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  dragText: {
    color: colors.amber,
    fontWeight: "700",
    fontSize: 13,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    zIndex: 2,
  },
  placeholderText: {
    color: colors.paper,
    textAlign: "center",
  },
  notice: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 25,
    color: colors.amber,
    textAlign: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(15,28,46,0.88)",
    borderRadius: 8,
    overflow: "hidden",
  },
});
