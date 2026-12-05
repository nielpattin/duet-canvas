import type { CanvasEditor } from "../editor.ts";
import { fitCamera, zoomAtViewportPoint, zoomCameraTo, type Size } from "../model/camera.ts";
import type { Box } from "../model/geometry.ts";
import { uniteBoxes } from "../model/geometry.ts";
import { sceneContext, type Scene } from "../render/scene.ts";
import { getShapeUtil, shapeBounds } from "../render/shapeUtils.tsx";
import type { ZoomCommand } from "./keyboard.ts";
import { selectionBounds } from "./selection.ts";
import { JUMP_TWEEN_MS, ZOOM_TWEEN_MS, tweenCamera } from "./cameraTween.ts";

export const ZOOM_STEP = 1.2;
/** Breathing room around fitted content, in viewport pixels. */
export const FIT_PADDING = 48;

/** Everything drawn on the page, or null when the page is empty. */
export function pageBounds(scene: Scene): Box | null {
  const ctx = sceneContext(scene);
  let box: Box | null = null;
  for (const shape of scene.ordered) {
    if (!getShapeUtil(shape)) continue;
    const bounds = shapeBounds(shape, ctx);
    box = box ? uniteBoxes(box, bounds) : bounds;
  }
  return box;
}

export function applyZoom(
  editor: CanvasEditor,
  size: Size,
  command: ZoomCommand,
  scene: Scene,
): void {
  const camera = editor.camera.get();
  if (command === "in" || command === "out") {
    const factor = command === "in" ? ZOOM_STEP : 1 / ZOOM_STEP;
    tweenCamera(
      editor,
      size,
      zoomAtViewportPoint(camera, { x: size.w / 2, y: size.h / 2 }, camera.z * factor),
      ZOOM_TWEEN_MS,
    );
    return;
  }
  if (command === "actual") {
    // Keep the page point in the middle of the screen in place; do not snap to
    // the page origin.
    tweenCamera(editor, size, zoomCameraTo(camera, size, 1), JUMP_TWEEN_MS);
    return;
  }
  const bounds =
    command === "fit"
      ? pageBounds(scene)
      : selectionBounds(scene, editor.selection.selectedIds.get());
  const fitted = fitCamera(bounds, size, FIT_PADDING);
  if (fitted) tweenCamera(editor, size, fitted, JUMP_TWEEN_MS);
}
