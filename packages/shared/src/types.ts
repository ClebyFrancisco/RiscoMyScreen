export type DeviceType = "desktop" | "tablet";

export type ConnectionStatus =
  | "disconnected"
  | "searching"
  | "connecting"
  | "connected"
  | "reconnecting";

export type Tool = "pen" | "eraser" | "select";

export type PointerType = "pen" | "touch" | "mouse" | "unknown";

export type MessageType =
  | "hello"
  | "discover"
  | "connect"
  | "screen_info"
  | "screen_frame"
  | "pointer_down"
  | "pointer_move"
  | "pointer_up"
  | "stroke"
  | "erase"
  | "undo"
  | "redo"
  | "clear"
  | "new_page"
  | "change_page"
  | "save"
  | "saved"
  | "select"
  | "ping"
  | "pong"
  | "disconnect"
  | "error";

export type DiscoveredHost = {
  deviceName: string;
  ip: string;
  port: number;
  protocol: string;
  version: string;
  os?: string;
};

export type MonitorInfo = {
  id: string;
  name: string;
  width: number;
  height: number;
  isPrimary: boolean;
  x: number;
  y: number;
};

export type NormalizedPoint = {
  x: number;
  y: number;
};

export type StrokePoint = NormalizedPoint & {
  timestamp: number;
  pressure?: number;
};
