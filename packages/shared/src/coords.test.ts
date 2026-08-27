import { describe, expect, it } from "vitest";
import {
  containRect,
  hitTestHandle,
  hitTestStroke,
  normalizedToMonitor,
  pickNearestStroke,
  pointerToNormalized,
  reconstructStrokes,
  resizeBoundsFromHandle,
  strokeBounds,
  strokeWidthToPixels,
  transformStrokePoints,
  translateStrokePoints,
} from "./coords";

describe("containRect letterbox", () => {
  it("pillarboxes a 16:9 screen on a 16:10 tablet", () => {
    const rect = containRect(1920, 1200, 1920 / 1080);
    expect(rect.width).toBeCloseTo(1920);
    expect(rect.height).toBeCloseTo(1080);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y).toBeCloseTo(60);
  });

  it("letterboxes a 16:9 screen on a taller tablet", () => {
    const rect = containRect(1280, 800, 2560 / 1440);
    expect(rect.width / rect.height).toBeCloseTo(2560 / 1440);
    expect(rect.x).toBeCloseTo(0);
  });

  it("maps a 2560x1600 tablet onto a 1920x1080 monitor without stretching", () => {
    const rect = containRect(2560, 1600, 1920 / 1080);
    expect(rect.width / rect.height).toBeCloseTo(16 / 9);
    expect(rect.width).toBeLessThanOrEqual(2560);
    expect(rect.height).toBeLessThanOrEqual(1600);
  });
});

describe("pointer mapping", () => {
  it("converts tablet points inside the image to 0..1", () => {
    const rect = containRect(1920, 1200, 16 / 9);
    const topLeft = pointerToNormalized(rect.x, rect.y, rect);
    const bottomRight = pointerToNormalized(
      rect.x + rect.width,
      rect.y + rect.height,
      rect,
    );
    expect(topLeft).toEqual({ x: 0, y: 0 });
    expect(bottomRight).toEqual({ x: 1, y: 1 });
  });

  it("ignores touches in the letterbox", () => {
    const rect = containRect(1920, 1200, 16 / 9);
    expect(pointerToNormalized(10, 10, rect)).toBeNull();
  });

  it("maps normalized points onto the selected monitor", () => {
    const point = normalizedToMonitor(0.5, 0.25, 1920, 1080);
    expect(point).toEqual({ x: 960, y: 270 });
  });

  it("scales stroke width against the smaller monitor edge", () => {
    expect(strokeWidthToPixels(0.004, 1920, 1080)).toBeCloseTo(4.32);
    expect(strokeWidthToPixels(0.004, 2560, 1440)).toBeCloseTo(5.76);
  });
});

describe("stroke reconstruction", () => {
  it("rebuilds a stroke from down / move / up", () => {
    const strokes = reconstructStrokes([
      { type: "pointer_down", strokeId: "a", x: 0.1, y: 0.1 },
      { type: "pointer_move", strokeId: "a", x: 0.2, y: 0.15 },
      { type: "pointer_move", strokeId: "a", x: 0.3, y: 0.2 },
      { type: "pointer_up", strokeId: "a", x: 0.35, y: 0.22 },
    ]);
    expect(strokes).toHaveLength(1);
    expect(strokes[0]?.points).toHaveLength(4);
  });

  it("keeps multiple strokes independent", () => {
    const strokes = reconstructStrokes([
      { type: "pointer_down", strokeId: "a", x: 0, y: 0 },
      { type: "pointer_down", strokeId: "b", x: 1, y: 1 },
      { type: "pointer_up", strokeId: "a", x: 0.1, y: 0.1 },
      { type: "pointer_up", strokeId: "b", x: 0.9, y: 0.9 },
    ]);
    expect(strokes).toHaveLength(2);
    expect(strokes.map((s) => s.strokeId).sort()).toEqual(["a", "b"]);
  });
});

describe("stroke geometry", () => {
  const line = [
    { x: 0.2, y: 0.2 },
    { x: 0.6, y: 0.2 },
  ];

  it("pads AABB by half the stroke width", () => {
    const bounds = strokeBounds(line, 0.04);
    expect(bounds).not.toBeNull();
    expect(bounds?.x).toBeCloseTo(0.18);
    expect(bounds?.y).toBeCloseTo(0.18);
    expect(bounds?.width).toBeCloseTo(0.44);
    expect(bounds?.height).toBeCloseTo(0.04);
  });

  it("hits a polyline near the ink and misses far away", () => {
    expect(hitTestStroke({ x: 0.4, y: 0.2 }, line, 0.004)).not.toBeNull();
    expect(hitTestStroke({ x: 0.9, y: 0.9 }, line, 0.004)).toBeNull();
  });

  it("picks the nearest stroke", () => {
    const strokes = [
      { id: "a", width: 0.004, points: line },
      {
        id: "b",
        width: 0.004,
        points: [
          { x: 0.8, y: 0.8 },
          { x: 0.9, y: 0.9 },
        ],
      },
    ];
    expect(pickNearestStroke({ x: 0.4, y: 0.205 }, strokes)?.id).toBe("a");
  });

  it("translates and resizes stroke points from the opposite handle", () => {
    const moved = translateStrokePoints(line, 0.1, -0.05);
    expect(moved[0]?.x).toBeCloseTo(0.3);
    expect(moved[0]?.y).toBeCloseTo(0.15);

    const bounds = strokeBounds(line, 0)!;
    const next = resizeBoundsFromHandle(bounds, "se", {
      x: bounds.x + bounds.width * 2,
      y: bounds.y + bounds.height * 2,
    });
    const scaled = transformStrokePoints(line, bounds, next);
    expect(scaled[0]?.x).toBeCloseTo(0.2);
    expect(scaled[1]?.x).toBeCloseTo(1.0);
  });

  it("detects selection handles", () => {
    const bounds = { x: 0.2, y: 0.2, width: 0.4, height: 0.2 };
    expect(hitTestHandle({ x: 0.2, y: 0.2 }, bounds, 0.04)).toBe("nw");
    expect(hitTestHandle({ x: 0.6, y: 0.4 }, bounds, 0.04)).toBe("se");
    expect(hitTestHandle({ x: 0.4, y: 0.3 }, bounds, 0.04)).toBeNull();
  });
});
