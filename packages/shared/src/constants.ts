export const APP_NAME = "RiscoMyScreen";
export const APP_VERSION = "0.1.0";

export const PROTOCOL_NAME = "RISCOSCREEN";
export const PROTOCOL_VERSION = "1";
export const PROTOCOL_ID = `${PROTOCOL_NAME}/${PROTOCOL_VERSION}`;

export const SERVICE_NAME = "RiscoMyScreen";

/** WebSocket + HTTP hello */
export const WS_PORT = 45678;

/** UDP discovery beacon / probe */
export const UDP_DISCOVERY_PORT = 45679;

export const FRAME_MAX_EDGE = 1280;
export const FRAME_FPS = 8;
export const JPEG_QUALITY = 65;

export const DEFAULT_STROKE_COLOR = "#1A1A1A";
/** Normalized against min(monitorWidth, monitorHeight). ~4px on 1080p. */
export const DEFAULT_STROKE_WIDTH = 0.004;

export const DEFAULT_PAGE_ID = "page-1";

/** Classroom ink colors shown in the tablet palette. */
export const STROKE_PALETTE = [
  "#1A1A1A",
  "#E05A4F",
  "#2F80ED",
  "#27AE60",
  "#F2C94C",
  "#F2994A",
  "#9B51E0",
  "#FFFFFF",
] as const;

export const SELECTION_COLOR = "#E8A838";

/** Normalized handle size for the selection bounding box. */
export const SELECTION_HANDLE_SIZE = 0.028;

export function nextPageId(existing: readonly string[]): string {
  let max = 0;
  for (const id of existing) {
    const match = /^page-(\d+)$/.exec(id);
    if (match) {
      max = Math.max(max, Number(match[1]));
    }
  }
  return `page-${max + 1}`;
}

export const PING_INTERVAL_MS = 4000;
export const DISCOVERY_BEACON_INTERVAL_MS = 1000;
export const SUBNET_PROBE_TIMEOUT_MS = 450;
export const SUBNET_PROBE_CONCURRENCY = 48;

export const FRAME_MAGIC = "RSF1";
