import type { Camera, Size } from "./camera.ts";
import type { Box, Point } from "./geometry.ts";
import { uniteBoxes } from "./geometry.ts";

/** How much page space frames the content in the minimap. */
const MARGIN = 0.06;

/** Where the world's page coordinates land in the minimap, in minimap pixels. */
export interface MinimapFit {
  scale: number;
  x: number;
  y: number;
}

/**
 * The page-space area the minimap shows: all content plus the current viewport,
 * so the viewport indicator never leaves the map.
 */
export function minimapWorld(content: Box | null, viewport: Box): Box {
  const base = content ? uniteBoxes(content, viewport) : viewport;
  const padX = Math.max(1, base.w) * MARGIN;
  const padY = Math.max(1, base.h) * MARGIN;
  return { x: base.x - padX, y: base.y - padY, w: base.w + padX * 2, h: base.h + padY * 2 };
}

/** Aspect-fit the world into the map, centring the leftover space. */
export function fitMinimap(world: Box, map: Size): MinimapFit {
  const scale = Math.min(map.w / Math.max(1, world.w), map.h / Math.max(1, world.h));
  return {
    scale,
    x: (map.w - world.w * scale) / 2 - world.x * scale,
    y: (map.h - world.h * scale) / 2 - world.y * scale,
  };
}

export function pageToMinimap(fit: MinimapFit, point: Point): Point {
  return { x: point.x * fit.scale + fit.x, y: point.y * fit.scale + fit.y };
}

export function minimapToPage(fit: MinimapFit, point: Point): Point {
  return { x: (point.x - fit.x) / fit.scale, y: (point.y - fit.y) / fit.scale };
}

/** The camera that puts `page` in the centre of the viewport, keeping the zoom. */
export function cameraCenteredOn(camera: Camera, page: Point, viewport: Size): Camera {
  return {
    x: page.x - viewport.w / 2 / camera.z,
    y: page.y - viewport.h / 2 / camera.z,
    z: camera.z,
  };
}
