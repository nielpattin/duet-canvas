import type { TLShape } from "@tldraw/tlschema";
import type { Box, Point } from "../model/geometry.ts";
import { getShapeUtil, shapeBounds } from "../render/shapeUtils.tsx";
import { sceneContext, type Scene } from "../render/scene.ts";

export function hitTest(scene: Scene, point: Point, tolerance = 8): TLShape | undefined {
  const ctx = sceneContext(scene);
  for (let index = scene.ordered.length - 1; index >= 0; index--) {
    const shape = scene.ordered[index]!;
    if (shape.isLocked) continue;
    const util = getShapeUtil(shape);
    if (!util) continue;
    if (util.hitTest?.(shape, point, ctx, tolerance)) return shape;
  }
  return undefined;
}

/** Every shape under a point, bottom to top, for tools like the eraser. */
export function hitTestAll(scene: Scene, point: Point, tolerance = 8): TLShape[] {
  const ctx = sceneContext(scene);
  return scene.ordered.filter((shape) => {
    if (shape.isLocked) return false;
    const util = getShapeUtil(shape);
    return util?.hitTest?.(shape, point, ctx, tolerance) ?? false;
  });
}

export function shapeHit(scene: Scene, shape: TLShape, point: Point, tolerance = 8): boolean {
  const util = getShapeUtil(shape);
  return util?.hitTest?.(shape, point, sceneContext(scene), tolerance) ?? false;
}

/** The ids a marquee selects: every shape it touches, plus any base selection. */
export function marqueeSelection(scene: Scene, box: Box, base: string[] = []): string[] {
  const hits = boundsIntersectBox(scene, box).map((shape) => shape.id);
  return [...new Set([...base, ...hits])];
}

export function boundsIntersectBox(scene: Scene, box: Box): TLShape[] {
  const ctx = sceneContext(scene);
  return scene.ordered.filter((shape) => {
    if (shape.isLocked) return false;
    const bounds = shapeBounds(shape, ctx);
    return (
      bounds.x + bounds.w >= box.x &&
      bounds.x <= box.x + box.w &&
      bounds.y + bounds.h >= box.y &&
      bounds.y <= box.y + box.h
    );
  });
}
