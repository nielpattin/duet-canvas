import { useSyncExternalStore } from "react";

// The chat panel lives outside the canvas, so the engine feeds it the resolved
// light/dark value (setDarkMode) and live theme changes.
function guessDark() {
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

// The guess only avoids a light flash before the editor mounts; the engine's value replaces it right after.
let dark = guessDark();
const listeners = new Set<() => void>();

export function setDarkMode(value: boolean) {
  if (value === dark) return;
  dark = value;
  for (const l of listeners) l();
}

export const useDarkMode = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => dark,
  );
