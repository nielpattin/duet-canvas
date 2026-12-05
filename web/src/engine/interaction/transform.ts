import type { TLShape } from "@tldraw/tlschema";
import type { Box, Point } from "../model/geometry.ts";

/** Which sides a drag moves; the corner handles move two, the edges one. */
export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export function resizeBox(box: Box, handle: ResizeHandle, point: Point): Box {
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");
  let left = box.x;
  let right = box.x + box.w;
  let top = box.y;
  let bottom = box.y + box.h;
  if (west) left = point.x;
  if (east) right = point.x;
  if (north) top = point.y;
  if (south) bottom = point.y;
  const min = 10;
  if (right - left < min) {
    if (west) left = right - min;
    else right = left + min;
  }
  if (bottom - top < min) {
    if (north) top = bottom - min;
    else bottom = top + min;
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function resizeShapes(
  originals: Array<{ shape: TLShape; bounds: Box }>,
  startBox: Box,
  nextBox: Box,
): TLShape[] {
  const sx = nextBox.w / Math.max(1, startBox.w);
  const sy = nextBox.h / Math.max(1, startBox.h);
  return originals.map(({ shape, bounds }) => {
    const x = nextBox.x + (bounds.x - startBox.x) * sx;
    const y = nextBox.y + (bounds.y - startBox.y) * sy;
    const props = { ...(shape.props as Record<string, unknown>) };
    if (
      ["geo", "media-card", "frame", "image", "video", "embed", "bookmark"].includes(shape.type)
    ) {
      if (typeof props.w === "number") props.w = Math.max(1, props.w * sx);
      if (typeof props.h === "number") props.h = Math.max(1, props.h * sy);
    } else if (shape.type === "text" && typeof props.w === "number") {
      props.w = Math.max(1, props.w * sx);
    }
    return { ...shape, x, y, props } as TLShape;
  });
}

export function rotateShapes(shapes: TLShape[], delta: number): TLShape[] {
  return shapes.map((shape) => ({ ...shape, rotation: shape.rotation + delta }) as TLShape);
}

export function snapOffset(
  box: Box,
  others: Box[],
  dx: number,
  dy: number,
  threshold: number,
): { dx: number; dy: number } {
  let bestX = threshold + 1;
  let bestY = threshold + 1;
  let snappedX = dx;
  let snappedY = dy;
  const moved = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
  for (const other of others) {
    const xTargets = [other.x, other.x + other.w, other.x + other.w / 2];
    const xEdges = [moved.x, moved.x + moved.w, moved.x + moved.w / 2];
    for (const target of xTargets) {
      for (const edge of xEdges) {
        const delta = target - edge;
        if (Math.abs(delta) <= threshold && Math.abs(delta) < Math.abs(bestX)) {
          bestX = delta;
          snappedX = dx + delta;
        }
      }
    }
    const yTargets = [other.y, other.y + other.h, other.y + other.h / 2];
    const yEdges = [moved.y, moved.y + moved.h, moved.y + moved.h / 2];
    for (const target of yTargets) {
      for (const edge of yEdges) {
        const delta = target - edge;
        if (Math.abs(delta) <= threshold && Math.abs(delta) < Math.abs(bestY)) {
          bestY = delta;
          snappedY = dy + delta;
        }
      }
    }
  }
  return { dx: snappedX, dy: snappedY };
}
