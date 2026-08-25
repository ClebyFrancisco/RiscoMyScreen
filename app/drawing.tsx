import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  Canvas,
  Fill,
  Image as SkiaImage,
  Path,
  Skia,
  type SkImage,
} from "@shopify/react-native-skia";
import * as Device from "expo-device";
import {
  DEFAULT_STROKE_COLOR,
  DEFAULT_STROKE_WIDTH,
  containRect,
  pointerToNormalized,
  strokeWidthToPixels,
  type PointerMessage,
  type PointerType,
} from "riscomyscreen-shared";
import { Toolbar } from "../src/components/Toolbar";
import { DesktopClient } from "../src/network/client";
import { getInputMode } from "../src/settings/inputMode";
import { colors } from "../src/theme";

type LocalStroke = {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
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

export default function DrawingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ip?: string; port?: string }>();
  const ip = params.ip ?? "";
  const port = Number(params.port ?? 45678);
  const { width: windowWidth } = useWindowDimensions();

  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected" | "reconnecting">(
    "connecting",
  );
  const [frameImage, setFrameImage] = useState<SkImage | null>(null);
  const [aspect, setAspect] = useState(16 / 9);
  const [stage, setStage] = useState({ width: windowWidth, height: 400 });
  const [strokes, setStrokes] = useState<LocalStroke[]>([]);
  const [hiddenToolbar, setHiddenToolbar] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const clientRef = useRef<DesktopClient | null>(null);
  const activeRef = useRef<LocalStroke | null>(null);
  const frameRef = useRef<SkImage | null>(null);

  const contentRect = useMemo(
    () => containRect(stage.width, stage.height, aspect),
    [stage, aspect],
  );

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

  function emit(partial: Omit<PointerMessage, "pageId" | "color" | "width" | "tool" | "timestamp"> & {
    type: PointerMessage["type"];
  }) {
    const message: PointerMessage = {
      type: partial.type,
      pageId: "page-1",
      strokeId: partial.strokeId,
      x: partial.x,
      y: partial.y,
      timestamp: Date.now(),
      color: DEFAULT_STROKE_COLOR,
      width: DEFAULT_STROKE_WIDTH,
      tool: "pen",
      pointerType: partial.pointerType,
    };
    clientRef.current?.sendPointer(message);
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
      color: DEFAULT_STROKE_COLOR,
      width: DEFAULT_STROKE_WIDTH,
      points: [point],
    };
    activeRef.current = stroke;
    setStrokes((current) => [...current, stroke]);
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
    setStrokes((current) =>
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

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((event) => {
      down(event.x, event.y, mapPointerType(event.pointerType));
    })
    .onChange((event) => {
      move(event.x, event.y);
    })
    .onFinalize((event) => {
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

  return (
    <View style={styles.safe}>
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
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <View style={styles.toolbarWrap} pointerEvents="box-none">
        <Toolbar
          hidden={hiddenToolbar}
          onToggle={() => setHiddenToolbar((value) => !value)}
          onOpenSettings={() => router.push("/settings")}
          statusLabel={statusLabel}
          connected={status === "connected"}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#000",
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
  placeholder: {
    ...StyleSheet.absoluteFillObject,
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
    color: colors.amber,
    textAlign: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.ink,
  },
});
