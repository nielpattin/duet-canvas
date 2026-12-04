import type { Box, Point } from "./geometry.ts";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;

export interface Camera {
  x: number;
  y: number;
  z: number;
}

export interface Size {
  w: number;
  h: number;
}

export const DEFAULT_CAMERA: Camera = { x: 0, y: 0, z: 1 };

export function pageToViewport(camera: Camera, point: Point): Point {
  return { x: (point.x - camera.x) * camera.z, y: (point.y - camera.y) * camera.z };
}

export function viewportToPage(camera: Camera, point: Point): Point {
  return { x: point.x / camera.z + camera.x, y: point.y / camera.z + camera.y };
}

export function zoomAtViewportPoint(camera: Camera, anchor: Point, zoom: number): Camera {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const page = viewportToPage(camera, anchor);
  return { x: page.x - anchor.x / next, y: page.y - anchor.y / next, z: next };
}

export function panByViewport(camera: Camera, delta: Point): Camera {
  return { x: camera.x - delta.x / camera.z, y: camera.y - delta.y / camera.z, z: camera.z };
}

/** The page-space rectangle currently visible through `viewport`. */
export function visiblePageBounds(camera: Camera, viewport: Size): Box {
  return {
    x: camera.x,
    y: camera.y,
    w: viewport.w / camera.z,
    h: viewport.h / camera.z,
  };
}

/** The camera that puts `page` in the centre of the viewport, keeping the zoom. */
export function cameraCenteredOn(camera: Camera, page: Point, viewport: Size): Camera {
  return {
    x: page.x - viewport.w / 2 / camera.z,
    y: page.y - viewport.h / 2 / camera.z,
    z: camera.z,
  };
}

export function fitBounds(bounds: Box, viewport: Size, padding = 0): Camera {
  const w = Math.max(1, viewport.w - padding * 2);
  const h = Math.max(1, viewport.h - padding * 2);
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min(w / bounds.w, h / bounds.h)));
  return {
    x: bounds.x - (viewport.w / z - bounds.w) / 2,
    y: bounds.y - (viewport.h / z - bounds.h) / 2,
    z,
  };
}
