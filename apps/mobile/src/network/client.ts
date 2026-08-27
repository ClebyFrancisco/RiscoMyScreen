import {
  APP_VERSION,
  PROTOCOL_ID,
  decodeFrameHeader,
  encodeJsonMessage,
  tryParseProtocolMessage,
  type PointerMessage,
  type ProtocolMessage,
  type ScreenInfoMessage,
} from "riscomyscreen-shared";

export type FramePayload = {
  jpegBase64: string;
  width: number;
  height: number;
};

type ClientHandlers = {
  onStatus: (status: "connecting" | "connected" | "disconnected" | "reconnecting") => void;
  onMessage: (message: ProtocolMessage) => void;
  onFrame: (frame: FramePayload) => void;
  onError: (message: string) => void;
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function toUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}

export class DesktopClient {
  private ws: WebSocket | null = null;
  private closedByUser = false;
  private retries = 0;

  constructor(
    private readonly ip: string,
    private readonly port: number,
    private readonly deviceName: string,
    private readonly handlers: ClientHandlers,
  ) {}

  connect() {
    this.closedByUser = false;
    this.open();
  }

  disconnect() {
    this.closedByUser = true;
    this.ws?.close();
    this.ws = null;
    this.handlers.onStatus("disconnected");
  }

  sendPointer(message: PointerMessage) {
    this.send(message);
  }

  sendJson(message: ProtocolMessage) {
    this.send(message);
  }

  private open() {
    this.handlers.onStatus(this.retries > 0 ? "reconnecting" : "connecting");
    const ws = new WebSocket(`ws://${this.ip}:${this.port}/ws`);
    this.ws = ws;
    ws.binaryType = "arraybuffer";

    ws.onopen = () => {
      this.retries = 0;
      this.handlers.onStatus("connected");
      this.send({
        type: "connect",
        protocol: PROTOCOL_ID,
        deviceName: this.deviceName,
        deviceType: "tablet",
      });
    };

    ws.onmessage = (event) => {
      const data = event.data;
      if (typeof data === "string") {
        this.handleText(data);
        return;
      }
      if (typeof Blob !== "undefined" && data instanceof Blob) {
        data
          .arrayBuffer()
          .then((buffer) => this.handleBinary(new Uint8Array(buffer)))
          .catch(() => this.handlers.onError("Falha ao ler o quadro da tela."));
        return;
      }
      const bytes = toUint8Array(data);
      if (bytes) {
        this.handleBinary(bytes);
      }
    };

    ws.onerror = () => {
      this.handlers.onError("Não foi possível conectar ao computador.");
    };

    ws.onclose = () => {
      this.ws = null;
      if (this.closedByUser) {
        this.handlers.onStatus("disconnected");
        return;
      }
      this.retries += 1;
      this.handlers.onStatus("reconnecting");
      setTimeout(() => {
        if (!this.closedByUser) {
          this.open();
        }
      }, Math.min(1500 * this.retries, 5000));
    };
  }

  private handleText(text: string) {
    try {
      const parsed = tryParseProtocolMessage(JSON.parse(text) as unknown);
      if (!parsed) {
        return;
      }
      if (parsed.type === "screen_frame") {
        this.handlers.onFrame({
          jpegBase64: parsed.data,
          width: parsed.width,
          height: parsed.height,
        });
        return;
      }
      this.handlers.onMessage(parsed);
    } catch {
      // ignore malformed frames
    }
  }

  private handleBinary(bytes: Uint8Array) {
    try {
      const header = decodeFrameHeader(bytes);
      const jpeg = bytes.subarray(header.jpegOffset);
      this.handlers.onFrame({
        jpegBase64: bytesToBase64(jpeg),
        width: header.width,
        height: header.height,
      });
    } catch (error) {
      this.handlers.onError(
        error instanceof Error ? error.message : "Falha ao ler o quadro da tela.",
      );
    }
  }

  private send(message: ProtocolMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(encodeJsonMessage(message));
    }
  }
}

export function isScreenInfo(message: ProtocolMessage): message is ScreenInfoMessage {
  return message.type === "screen_info";
}

export { APP_VERSION };
