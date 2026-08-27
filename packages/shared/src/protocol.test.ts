import { describe, expect, it } from "vitest";
import {
  PROTOCOL_ID,
  decodeFrameHeader,
  encodeFrameHeader,
  encodeJsonMessage,
  parseJsonMessage,
  tryParseProtocolMessage,
} from "./index";

describe("protocol messages", () => {
  it("round-trips a hello message", () => {
    const encoded = encodeJsonMessage({
      type: "hello",
      protocol: PROTOCOL_ID,
      deviceName: "PC-CLEBY",
      deviceType: "desktop",
      appVersion: "0.1.0",
      port: 45678,
      os: "Windows 11",
    });

    const parsed = parseJsonMessage(encoded);
    expect(parsed.type).toBe("hello");
    if (parsed.type === "hello") {
      expect(parsed.deviceName).toBe("PC-CLEBY");
      expect(parsed.protocol).toBe("RISCOSCREEN/1");
    }
  });

  it("round-trips pointer events", () => {
    const down = parseJsonMessage(
      encodeJsonMessage({
        type: "pointer_down",
        pageId: "page-1",
        strokeId: "s1",
        x: 0.25,
        y: 0.5,
        timestamp: 1,
        color: "#1A1A1A",
        width: 0.004,
        tool: "pen",
        pointerType: "pen",
      }),
    );
    expect(down.type).toBe("pointer_down");
  });

  it("rejects invalid protocol version", () => {
    const result = tryParseProtocolMessage({
      type: "hello",
      protocol: "RISCOSCREEN/99",
      deviceName: "PC",
      deviceType: "desktop",
      appVersion: "0.1.0",
      port: 45678,
    });
    expect(result).toBeNull();
  });

  it("rejects pointer coordinates outside 0..1", () => {
    const result = tryParseProtocolMessage({
      type: "pointer_move",
      pageId: "page-1",
      strokeId: "s1",
      x: 1.2,
      y: 0.5,
      timestamp: 1,
      color: "#000",
      width: 0.004,
      tool: "pen",
    });
    expect(result).toBeNull();
  });

  it("round-trips a JSON screen frame", () => {
    const parsed = parseJsonMessage(
      encodeJsonMessage({
        type: "screen_frame",
        width: 1280,
        height: 720,
        mime: "image/jpeg",
        data: "AAAA",
      }),
    );
    expect(parsed.type).toBe("screen_frame");
    if (parsed.type === "screen_frame") {
      expect(parsed.width).toBe(1280);
      expect(parsed.data).toBe("AAAA");
    }
  });

  it("encodes and decodes binary frame headers", () => {
    const header = encodeFrameHeader(1280, 720);
    const decoded = decodeFrameHeader(header);
    expect(decoded.width).toBe(1280);
    expect(decoded.height).toBe(720);
    expect(decoded.jpegOffset).toBe(12);
  });

  it("round-trips drawing control messages", () => {
    const erase = parseJsonMessage(
      encodeJsonMessage({ type: "erase", pageId: "page-1", strokeId: "s1" }),
    );
    expect(erase).toEqual({ type: "erase", pageId: "page-1", strokeId: "s1" });

    const clear = parseJsonMessage(encodeJsonMessage({ type: "clear", pageId: "page-2" }));
    expect(clear.type).toBe("clear");

    const select = parseJsonMessage(
      encodeJsonMessage({ type: "select", pageId: "page-1", strokeId: null }),
    );
    expect(select).toEqual({ type: "select", pageId: "page-1", strokeId: null });

    const stroke = parseJsonMessage(
      encodeJsonMessage({
        type: "stroke",
        pageId: "page-1",
        strokeId: "s1",
        color: "#E05A4F",
        width: 0.004,
        points: [
          { x: 0.1, y: 0.2 },
          { x: 0.3, y: 0.4 },
        ],
      }),
    );
    expect(stroke.type).toBe("stroke");
    if (stroke.type === "stroke") {
      expect(stroke.points).toHaveLength(2);
    }

    const saved = parseJsonMessage(
      encodeJsonMessage({ type: "saved", path: "C:\\\\Docs\\\\page.png" }),
    );
    expect(saved.type).toBe("saved");
  });
});
