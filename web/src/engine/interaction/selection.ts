import type { TLShape } from "@tldraw/tlschema";
import { uniteBoxes, type Box, type Point } from "../model/geometry.ts";
import { sceneContext, type Scene } from "../render/scene.ts";
import { shapeBounds } from "../render/shapeUtils.tsx";

export type SelectionHandle = "nw" | "ne" | "sw" | "se" | "rotate";

export function selectionBounds(scene: Scene, ids: string[]): Box | null {
  const ctx = sceneContext(scene);
  let box: Box | null = null;
  for (const shape of scene.ordered) {
    if (!ids.includes(shape.id)) continue;
    const bounds = shapeBounds(shape, ctx);
    box = box ? uniteBoxes(box, bounds) : bounds;
  }
  return box;
}

export function handlePoints(
  box: Box,
  zoom: number,
): Record<Exclude<SelectionHandle, "rotate">, Point> {
  return {
    nw: { x: box.x, y: box.y },
    ne: { x: box.x + box.w, y: box.y },
    sw: { x: box.x, y: box.y + box.h },
    se: { x: box.x + box.w, y: box.y + box.h },
  };
}

export function rotationHandlePoint(box: Box, zoom: number): Point {
  return { x: box.x + box.w / 2, y: box.y - 24 / zoom };
}

export function getSelectionHandle(box: Box, point: Point, zoom: number): SelectionHandle | null {
  const threshold = 10 / zoom;
  for (const [handle, corner] of Object.entries(handlePoints(box, zoom)) as Array<
    [Exclude<SelectionHandle, "rotate">, Point]
  >) {
    if (Math.hypot(point.x - corner.x, point.y - corner.y) <= threshold) return handle;
  }
  const rotation = rotationHandlePoint(box, zoom);
  if (Math.hypot(point.x - rotation.x, point.y - rotation.y) <= threshold) return "rotate";
  return null;
}

export function selectedShapes(scene: Scene, ids: string[]): TLShape[] {
  return scene.ordered.filter((shape) => ids.includes(shape.id));
}
