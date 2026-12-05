import type { CanvasEditor } from "../editor.ts";
import { interpolateCamera, type Camera, type Size } from "../model/camera.ts";

/** Zoom in and out glide quickly; jumping somewhere else takes a touch longer. */
export const ZOOM_TWEEN_MS = 120;
export const JUMP_TWEEN_MS = 200;

const running = new WeakMap<CanvasEditor, number>();

function same(a: Camera, b: Camera): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

/** Stops a camera move in flight, so a pan or wheel can take over. */
function cancelCameraTween(editor: CanvasEditor): void {
  const frame = running.get(editor);
  if (frame === undefined) return;
  cancelAnimationFrame(frame);
  running.delete(editor);
}

/**
 * Glides the camera to `target`. Each frame checks that nobody else moved the
 * camera; if they did, the tween steps aside instead of fighting it.
 */
export function tweenCamera(
  editor: CanvasEditor,
  viewport: Size,
  target: Camera,
  duration: number,
): void {
  cancelCameraTween(editor);
  const from = editor.camera.get();
  if (same(from, target)) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    editor.camera.set(target);
    return;
  }
  const startedAt = performance.now();
  let last = from;
  const step = (now: number) => {
    if (!same(editor.camera.get(), last)) {
      running.delete(editor);
      return;
    }
    const elapsed = (now - startedAt) / duration;
    const next = interpolateCamera(from, target, elapsed, viewport);
    editor.camera.set(next);
    last = next;
    if (elapsed >= 1) {
      editor.camera.set(target);
      running.delete(editor);
      return;
    }
    running.set(editor, requestAnimationFrame(step));
  };
  running.set(editor, requestAnimationFrame(step));
}
