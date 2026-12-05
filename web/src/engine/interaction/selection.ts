import type { TLShape } from "@tldraw/tlschema";
import { uniteBoxes, type Box, type Point } from "../model/geometry.ts";
import { sceneContext, type Scene } from "../render/scene.ts";
import { shapeBounds } from "../render/shapeUtils.tsx";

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

export function selectedShapes(scene: Scene, ids: string[]): TLShape[] {
  return scene.ordered.filter((shape) => ids.includes(shape.id));
}
