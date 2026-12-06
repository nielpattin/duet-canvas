import { atom } from "@tldraw/state";
import type { RecordsDiff } from "@tldraw/store";
import type { TLPageId, TLRecord } from "@tldraw/tlschema";
import { HistoryManager } from "./model/history.ts";
import { SelectionState } from "./model/selection.ts";
import { DEFAULT_PAGE_ID, sortedPages } from "./model/page.ts";
import type { Camera } from "./model/camera.ts";
import { createCanvasStore, type CanvasStore } from "./model/store.ts";

export const DEFAULT_CAMERA: Camera = { x: 0, y: 0, z: 1 };

export type Cursor = string | { type: string; rotation?: number };
export type StyleKey = "color" | "fill" | "dash" | "size" | "font" | "kind";
export type ToolStyle = Partial<Record<StyleKey, string>>;

export class CanvasEditor {
  readonly store: CanvasStore;
  readonly history = new HistoryManager();
  readonly selection = new SelectionState();
  readonly currentPageId = atom<TLPageId>("currentPageId", DEFAULT_PAGE_ID);
  readonly camera = atom<Camera>("camera", DEFAULT_CAMERA);
  readonly cursor = atom<Cursor>("cursor", "default");
  readonly currentToolId = atom<string>("currentToolId", "select");
  readonly isToolLocked = atom<boolean>("isToolLocked", false);
  readonly stylePreferences = atom<Record<string, ToolStyle>>("stylePreferences", {});
  readonly styleOpacity = atom<number>("styleOpacity", 1);
  readonly colorScheme = atom<"light" | "dark" | "system">("colorScheme", "light");

  constructor(store: CanvasStore = createCanvasStore()) {
    this.store = store;
    const first = sortedPages(store)[0];
    if (first) this.currentPageId.set(first.id);
  }

  setCursor(cursor: Cursor) {
    this.cursor.set(cursor);
  }

  setCurrentTool(id: string) {
    this.currentToolId.set(id);
  }

  // One user transaction: the diff is the unit of undo.
  run(fn: () => void): RecordsDiff<TLRecord> {
    const diff = this.store.extractingChanges(fn);
    this.history.record(diff);
    return diff;
  }

  undo(): boolean {
    return this.history.undo((diff) => this.store.applyDiff(diff, { runCallbacks: false }));
  }

  redo(): boolean {
    return this.history.redo((diff) => this.store.applyDiff(diff, { runCallbacks: false }));
  }
}
