import { z } from "zod";
import { PROTOCOL_ID } from "./constants";
import type { MessageType } from "./types";

const protocolId = z.literal(PROTOCOL_ID);

export const helloMessageSchema = z.object({
  type: z.literal("hello"),
  protocol: protocolId,
  deviceName: z.string().min(1),
  deviceType: z.enum(["desktop", "tablet"]),
  appVersion: z.string().min(1),
  port: z.number().int().positive(),
  os: z.string().optional(),
});

export const discoverAnnounceSchema = z.object({
  type: z.literal("discover"),
  protocol: protocolId,
  deviceName: z.string().min(1),
  service: z.literal("RiscoMyScreen"),
  port: z.number().int().positive(),
  version: z.string().min(1),
  ip: z.string().optional(),
  os: z.string().optional(),
});

export const connectMessageSchema = z.object({
  type: z.literal("connect"),
  protocol: protocolId,
  deviceName: z.string().min(1),
  deviceType: z.literal("tablet"),
});

export const screenInfoSchema = z.object({
  type: z.literal("screen_info"),
  monitorId: z.string().min(1),
  width: z.number().positive(),
  height: z.number().positive(),
  aspectRatio: z.number().positive(),
});

export const pointerTypeSchema = z.enum(["pen", "touch", "mouse", "unknown"]);

export const pointerMessageSchema = z.object({
  type: z.enum(["pointer_down", "pointer_move", "pointer_up"]),
  pageId: z.string().min(1),
  strokeId: z.string().min(1),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  timestamp: z.number(),
  color: z.string().min(1),
  width: z.number().positive(),
  tool: z.enum(["pen", "eraser"]),
  pointerType: pointerTypeSchema.optional(),
  pressure: z.number().min(0).max(1).optional(),
});

export const pingMessageSchema = z.object({
  type: z.literal("ping"),
  timestamp: z.number(),
});

export const pongMessageSchema = z.object({
  type: z.literal("pong"),
  timestamp: z.number(),
});

export const disconnectMessageSchema = z.object({
  type: z.literal("disconnect"),
  reason: z.string().optional(),
});

export const errorMessageSchema = z.object({
  type: z.literal("error"),
  code: z.string(),
  message: z.string(),
});

export const screenFrameMessageSchema = z.object({
  type: z.literal("screen_frame"),
  width: z.number().positive(),
  height: z.number().positive(),
  mime: z.literal("image/jpeg"),
  data: z.string().min(1),
});

export const strokePointSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const strokeMessageSchema = z.object({
  type: z.literal("stroke"),
  pageId: z.string().min(1),
  strokeId: z.string().min(1),
  color: z.string().min(1),
  width: z.number().positive(),
  points: z.array(strokePointSchema).min(1),
});

export const eraseMessageSchema = z.object({
  type: z.literal("erase"),
  pageId: z.string().min(1),
  strokeId: z.string().min(1),
});

export const clearMessageSchema = z.object({
  type: z.literal("clear"),
  pageId: z.string().min(1),
});

export const newPageMessageSchema = z.object({
  type: z.literal("new_page"),
  pageId: z.string().min(1),
});

export const changePageMessageSchema = z.object({
  type: z.literal("change_page"),
  pageId: z.string().min(1),
});

export const selectMessageSchema = z.object({
  type: z.literal("select"),
  pageId: z.string().min(1),
  strokeId: z.string().min(1).nullable(),
});

export const saveMessageSchema = z.object({
  type: z.literal("save"),
  pageId: z.string().min(1),
});

export const savedMessageSchema = z.object({
  type: z.literal("saved"),
  path: z.string().min(1),
});

export const protocolMessageSchema = z.union([
  helloMessageSchema,
  discoverAnnounceSchema,
  connectMessageSchema,
  screenInfoSchema,
  screenFrameMessageSchema,
  pointerMessageSchema,
  pingMessageSchema,
  pongMessageSchema,
  disconnectMessageSchema,
  errorMessageSchema,
  strokeMessageSchema,
  eraseMessageSchema,
  clearMessageSchema,
  newPageMessageSchema,
  changePageMessageSchema,
  selectMessageSchema,
  saveMessageSchema,
  savedMessageSchema,
]);

export type HelloMessage = z.infer<typeof helloMessageSchema>;
export type DiscoverAnnounce = z.infer<typeof discoverAnnounceSchema>;
export type ConnectMessage = z.infer<typeof connectMessageSchema>;
export type ScreenInfoMessage = z.infer<typeof screenInfoSchema>;
export type PointerMessage = z.infer<typeof pointerMessageSchema>;
export type PingMessage = z.infer<typeof pingMessageSchema>;
export type PongMessage = z.infer<typeof pongMessageSchema>;
export type DisconnectMessage = z.infer<typeof disconnectMessageSchema>;
export type ErrorMessage = z.infer<typeof errorMessageSchema>;
export type ScreenFrameMessage = z.infer<typeof screenFrameMessageSchema>;
export type StrokeMessage = z.infer<typeof strokeMessageSchema>;
export type EraseMessage = z.infer<typeof eraseMessageSchema>;
export type ClearMessage = z.infer<typeof clearMessageSchema>;
export type NewPageMessage = z.infer<typeof newPageMessageSchema>;
export type ChangePageMessage = z.infer<typeof changePageMessageSchema>;
export type SelectMessage = z.infer<typeof selectMessageSchema>;
export type SaveMessage = z.infer<typeof saveMessageSchema>;
export type SavedMessage = z.infer<typeof savedMessageSchema>;
export type ProtocolMessage = z.infer<typeof protocolMessageSchema>;

export function parseProtocolMessage(raw: unknown): ProtocolMessage {
  return protocolMessageSchema.parse(raw);
}

export function tryParseProtocolMessage(raw: unknown): ProtocolMessage | null {
  const result = protocolMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function parseJsonMessage(text: string): ProtocolMessage {
  return parseProtocolMessage(JSON.parse(text) as unknown);
}

export function encodeJsonMessage(message: ProtocolMessage): string {
  return JSON.stringify(message);
}

export const FRAME_HEADER_SIZE = 12;

export function encodeFrameHeader(width: number, height: number): Uint8Array {
  const header = new Uint8Array(FRAME_HEADER_SIZE);
  header[0] = 0x52; // R
  header[1] = 0x53; // S
  header[2] = 0x46; // F
  header[3] = 0x31; // 1
  const view = new DataView(header.buffer);
  view.setUint32(4, width, true);
  view.setUint32(8, height, true);
  return header;
}

export function decodeFrameHeader(buffer: ArrayBuffer | Uint8Array): {
  width: number;
  height: number;
  jpegOffset: number;
} {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < FRAME_HEADER_SIZE) {
    throw new Error("Quadro de tela incompleto.");
  }
  if (
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x53 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x31
  ) {
    throw new Error("Magic de quadro inválido.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(4, true),
    height: view.getUint32(8, true),
    jpegOffset: FRAME_HEADER_SIZE,
  };
}

export const USER_ERRORS = {
  noHosts: [
    "Nenhum computador encontrado.",
    "Certifique-se de que:",
    "• o RiscoMyScreen está aberto no PC;",
    "• o tablet e o PC estão no mesmo Wi-Fi;",
    "• a rede permite comunicação entre dispositivos.",
  ].join("\n"),
  connectFailed: "Não foi possível conectar ao computador.",
  connectionLost: "A conexão foi perdida.\nTentando reconectar...",
  isolation: [
    "Os dispositivos estão conectados ao Wi-Fi,",
    "mas a rede não permite comunicação direta entre eles.",
    "",
    "Conecte ambos a uma rede que permita comunicação entre dispositivos,",
    "ou ative o hotspot do Windows no notebook.",
  ].join("\n"),
  protocolMismatch: "Versão de protocolo incompatível. Atualize os dois aplicativos.",
} as const;

export const MVP_MESSAGE_TYPES: MessageType[] = [
  "hello",
  "discover",
  "connect",
  "screen_info",
  "screen_frame",
  "pointer_down",
  "pointer_move",
  "pointer_up",
  "stroke",
  "erase",
  "clear",
  "new_page",
  "change_page",
  "select",
  "save",
  "saved",
  "ping",
  "pong",
  "disconnect",
];
