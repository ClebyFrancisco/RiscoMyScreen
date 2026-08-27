export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Size = {
  width: number;
  height: number;
};

type NormalizedPoint = {
  x: number;
  y: number;
};

/** Letterbox/pillarbox rect that preserves content aspect ratio inside a container. */
export function containRect(
  containerWidth: number,
  containerHeight: number,
  contentAspect: number,
): Rect {
  if (containerWidth <= 0 || containerHeight <= 0 || contentAspect <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const containerAspect = containerWidth / containerHeight;
  if (containerAspect > contentAspect) {
    const height = containerHeight;
    const width = height * contentAspect;
    return {
      x: (containerWidth - width) / 2,
      y: 0,
      width,
      height,
    };
  }

  const width = containerWidth;
  const height = width / contentAspect;
  return {
    x: 0,
    y: (containerHeight - height) / 2,
    width,
    height,
  };
}

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return (
    x >= rect.x &&
    y >= rect.y &&
    x <= rect.x + rect.width &&
    y <= rect.y + rect.height
  );
}

/**
 * Maps a tablet pointer (in container pixels) to normalized 0..1 coordinates
 * relative to the contained screen image. Returns null when the pointer is in
 * the letterbox area.
 */
export function pointerToNormalized(
  clientX: number,
  clientY: number,
  contentRect: Rect,
): { x: number; y: number } | null {
  if (contentRect.width <= 0 || contentRect.height <= 0) {
    return null;
  }
  if (!pointInRect(clientX, clientY, contentRect)) {
    return null;
  }
  return {
    x: clamp01((clientX - contentRect.x) / contentRect.width),
    y: clamp01((clientY - contentRect.y) / contentRect.height),
  };
}

export function normalizedToMonitor(
  x: number,
  y: number,
  monitorWidth: number,
  monitorHeight: number,
): { x: number; y: number } {
  return {
    x: clamp01(x) * monitorWidth,
    y: clamp01(y) * monitorHeight,
  };
}

export function strokeWidthToPixels(
  normalizedWidth: number,
  monitorWidth: number,
  monitorHeight: number,
): number {
  const basis = Math.min(monitorWidth, monitorHeight);
  return Math.max(1, normalizedWidth * basis);
}

export function clamp01(value: number): number {
  if (Number.isNaN(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

export type HandleCorner = "nw" | "ne" | "sw" | "se";

const HANDLE_CORNERS: HandleCorner[] = ["nw", "ne", "sw", "se"];
const HIT_SLOP = 0.014;
const MIN_BOUNDS_SIZE = 0.008;

function minMaxPoints(points: NormalizedPoint[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} | null {
  if (points.length === 0) {
    return null;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY };
}

/** Axis-aligned bounds of a stroke, padded by half of its normalized width. */
export function strokeBounds(
  points: NormalizedPoint[],
  width: number,
): Rect | null {
  const extents = minMaxPoints(points);
  if (!extents) {
    return null;
  }
  const pad = Math.max(width, 0) / 2;
  return {
    x: extents.minX - pad,
    y: extents.minY - pad,
    width: Math.max(extents.maxX - extents.minX, 0) + width,
    height: Math.max(extents.maxY - extents.minY, 0) + width,
  };
}

function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Distance to the polyline if within the hit threshold; otherwise null. */
export function hitTestStroke(
  point: NormalizedPoint,
  points: NormalizedPoint[],
  width: number,
  extra = HIT_SLOP,
): number | null {
  if (points.length === 0) {
    return null;
  }
  const threshold = Math.max(width / 2, extra);
  let best = Infinity;
  if (points.length === 1) {
    best = Math.hypot(point.x - points[0].x, point.y - points[0].y);
  } else {
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      const distance = distancePointToSegment(
        point.x,
        point.y,
        previous.x,
        previous.y,
        current.x,
        current.y,
      );
      if (distance < best) {
        best = distance;
      }
    }
  }
  return best <= threshold ? best : null;
}

export function pickNearestStroke<T extends { points: NormalizedPoint[]; width: number }>(
  point: NormalizedPoint,
  strokes: T[],
): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const stroke of strokes) {
    const distance = hitTestStroke(point, stroke.points, stroke.width);
    if (distance !== null && distance < bestDistance) {
      best = stroke;
      bestDistance = distance;
    }
  }
  return best;
}

export function handleRects(bounds: Rect, handleSize: number): Record<HandleCorner, Rect> {
  const size = handleSize;
  const half = size / 2;
  return {
    nw: { x: bounds.x - half, y: bounds.y - half, width: size, height: size },
    ne: {
      x: bounds.x + bounds.width - half,
      y: bounds.y - half,
      width: size,
      height: size,
    },
    sw: {
      x: bounds.x - half,
      y: bounds.y + bounds.height - half,
      width: size,
      height: size,
    },
    se: {
      x: bounds.x + bounds.width - half,
      y: bounds.y + bounds.height - half,
      width: size,
      height: size,
    },
  };
}

export function hitTestHandle(
  point: NormalizedPoint,
  bounds: Rect,
  handleSize: number,
): HandleCorner | null {
  const handles = handleRects(bounds, handleSize);
  for (const corner of HANDLE_CORNERS) {
    if (pointInRect(point.x, point.y, handles[corner])) {
      return corner;
    }
  }
  return null;
}

export function oppositeHandle(corner: HandleCorner): HandleCorner {
  switch (corner) {
    case "nw":
      return "se";
    case "ne":
      return "sw";
    case "sw":
      return "ne";
    case "se":
      return "nw";
  }
}

export function translateStrokePoints(
  points: NormalizedPoint[],
  dx: number,
  dy: number,
): NormalizedPoint[] {
  return points.map((point) => ({ x: point.x + dx, y: point.y + dy }));
}

export function transformStrokePoints(
  points: NormalizedPoint[],
  fromBounds: Rect,
  toBounds: Rect,
): NormalizedPoint[] {
  const scaleX = fromBounds.width < 1e-8 ? 1 : toBounds.width / fromBounds.width;
  const scaleY = fromBounds.height < 1e-8 ? 1 : toBounds.height / fromBounds.height;
  return points.map((point) => ({
    x: toBounds.x + (point.x - fromBounds.x) * scaleX,
    y: toBounds.y + (point.y - fromBounds.y) * scaleY,
  }));
}

export function resizeBoundsFromHandle(
  startBounds: Rect,
  corner: HandleCorner,
  pointer: NormalizedPoint,
): Rect {
  const opposite = oppositeHandle(corner);
  const anchors: Record<HandleCorner, NormalizedPoint> = {
    nw: { x: startBounds.x, y: startBounds.y },
    ne: { x: startBounds.x + startBounds.width, y: startBounds.y },
    sw: { x: startBounds.x, y: startBounds.y + startBounds.height },
    se: { x: startBounds.x + startBounds.width, y: startBounds.y + startBounds.height },
  };
  const anchor = anchors[opposite];
  let x2 = pointer.x;
  let y2 = pointer.y;
  if (Math.abs(x2 - anchor.x) < MIN_BOUNDS_SIZE) {
    x2 = anchor.x + Math.sign(x2 - anchor.x || 1) * MIN_BOUNDS_SIZE;
  }
  if (Math.abs(y2 - anchor.y) < MIN_BOUNDS_SIZE) {
    y2 = anchor.y + Math.sign(y2 - anchor.y || 1) * MIN_BOUNDS_SIZE;
  }
  return {
    x: Math.min(anchor.x, x2),
    y: Math.min(anchor.y, y2),
    width: Math.abs(x2 - anchor.x),
    height: Math.abs(y2 - anchor.y),
  };
}

export type StrokeEvent = {
  type: "pointer_down" | "pointer_move" | "pointer_up";
  strokeId: string;
  x: number;
  y: number;
};

export type ReconstructedStroke = {
  strokeId: string;
  points: Array<{ x: number; y: number }>;
};

/** Rebuilds strokes from a stream of pointer events (used by tests and desktop). */
export function reconstructStrokes(events: StrokeEvent[]): ReconstructedStroke[] {
  const open = new Map<string, ReconstructedStroke>();
  const finished: ReconstructedStroke[] = [];

  for (const event of events) {
    if (event.type === "pointer_down") {
      open.set(event.strokeId, {
        strokeId: event.strokeId,
        points: [{ x: event.x, y: event.y }],
      });
      continue;
    }

    const current = open.get(event.strokeId);
    if (!current) {
      continue;
    }

    current.points.push({ x: event.x, y: event.y });

    if (event.type === "pointer_up") {
      finished.push(current);
      open.delete(event.strokeId);
    }
  }

  return [...finished, ...open.values()];
}
