export type EditCommand =
  | "undo"
  | "redo"
  | "delete"
  | "copy"
  | "cut"
  | "paste"
  | "duplicate"
  | "selectAll"
  | "mark";

export interface KeyLike {
  key: string;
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
export function editCommandFor(event: KeyLike): EditCommand | null {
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
