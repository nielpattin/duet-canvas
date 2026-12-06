export type EditCommand =
  | "undo"
  | "redo"
  | "delete"
  | "copy"
  | "cut"
  | "paste"
  | "duplicate"
  | "selectAll"
  | "mark"
  | "nextMark";

export type ZoomCommand = "in" | "out" | "actual" | "fit" | "fit-selection";

export interface KeyLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/**
 * The editing shortcuts that touch the selection or clipboard.
 *
 * These are resolved on every event instead of once at mount: the handlers need
 * the scene as it is now, not the one that existed when the listener was added.
 */
/**
 * Zoom shortcuts, matched on the physical key so Shift+0 still reads as digit 0.
 * Plain digits stay free for tools, so only a shifted 1 and 2 fit the view.
 */
export function zoomCommandFor(event: KeyLike): ZoomCommand | null {
  const code = event.code || keyFromText(event.key);
  if (code === "Equal" || code === "NumpadAdd") return "in";
  if (code === "Minus" || code === "NumpadSubtract") return "out";
  if (code === "Digit0" || code === "Numpad0") return "actual";
  if (!event.shiftKey) return null;
  if (code === "Digit1" || code === "Numpad1") return "fit";
  if (code === "Digit2" || code === "Numpad2") return "fit-selection";
  return null;
}

/** Fallback for events without `code`: the keys that render without Shift. */
function keyFromText(key: string): string {
  if (key === "=" || key === "+") return "Equal";
  if (key === "-" || key === "_") return "Minus";
  if (key === "0") return "Digit0";
  return "";
}

export function editCommandFor(event: KeyLike): EditCommand | null {
  if (event.shiftKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "m")
    return "nextMark";
  if (!event.ctrlKey && !event.metaKey) {
    return event.key === "Delete" || event.key === "Backspace" ? "delete" : null;
  }
  switch (event.key.toLowerCase()) {
    case "z":
      return event.shiftKey ? "redo" : "undo";
    case "c":
      return "copy";
    case "x":
      return "cut";
    case "v":
      return "paste";
    case "d":
      return "duplicate";
    case "a":
      return "selectAll";
    case "m":
      return "mark";
    default:
      return null;
  }
}
