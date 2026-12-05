import type { Box, Point } from "./geometry.ts";

export type SelectionHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "rotate";
export type ResizeHandle = Exclude<SelectionHandle, "rotate">;
/** The four handles that drag two sides at once. */
export type CornerHandle = "nw" | "ne" | "sw" | "se";

/** Screen-space radius of a resize handle. */
const HANDLE_RADIUS = 10;
/** Screen-space band around each edge that also resizes it. */
const EDGE_RADIUS = 6;
/** Screen-space ring just outside each corner that starts a rotation. */
const ROTATE_REACH = 24;

const CORNERS: CornerHandle[] = ["nw", "ne", "sw", "se"];

/** The visible handles: the four corners. The edges resize without a knob. */
export function selectionCorners(box: Box): Array<[CornerHandle, Point]> {
  const handles = handlePoints(box);
  return CORNERS.map((handle) => [handle, handles[handle]]);
}

export function handlePoints(box: Box): Record<ResizeHandle, Point> {
  const midX = box.x + box.w / 2;
  const midY = box.y + box.h / 2;
  return {
    nw: { x: box.x, y: box.y },
    n: { x: midX, y: box.y },
    ne: { x: box.x + box.w, y: box.y },
    e: { x: box.x + box.w, y: midY },
    se: { x: box.x + box.w, y: box.y + box.h },
    s: { x: midX, y: box.y + box.h },
    sw: { x: box.x, y: box.y + box.h },
    w: { x: box.x, y: midY },
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distance from `point` to the segment `a`-`b`. */
function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(point, a);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return distance(point, { x: a.x + t * dx, y: a.y + t * dy });
}

const EDGES: Array<[ResizeHandle, CornerHandle, CornerHandle]> = [
  ["n", "nw", "ne"],
  ["e", "ne", "se"],
  ["s", "sw", "se"],
  ["w", "nw", "sw"],
];

/**
 * Which selection handle sits under `point`, if any. Corners resize; the ring
 * just outside each corner rotates.
 */
export function getSelectionHandle(box: Box, point: Point, zoom: number): SelectionHandle | null {
  const radius = HANDLE_RADIUS / zoom;
  const handles = handlePoints(box);
  for (const [handle, at] of Object.entries(handles) as Array<[ResizeHandle, Point]>) {
    if (distance(point, at) <= radius) return handle;
  }
  // The edge is grabbable along its whole length, not only at its middle.
  const edgeRadius = EDGE_RADIUS / zoom;
  for (const [handle, from, to] of EDGES) {
    if (distanceToSegment(point, handles[from], handles[to]) <= edgeRadius) return handle;
  }
  const outside =
    point.x < box.x || point.x > box.x + box.w || point.y < box.y || point.y > box.y + box.h;
  if (!outside) return null;
  const reach = ROTATE_REACH / zoom;
  for (const corner of CORNERS) {
    if (distance(point, handles[corner]) <= reach) return "rotate";
  }
  return null;
}
