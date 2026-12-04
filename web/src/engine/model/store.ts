import { Store, type StoreSchema } from "@tldraw/store";
import type { TLRecord } from "@tldraw/tlschema";
import { canvasSchema } from "./schema.ts";

export type CanvasStore = Store<TLRecord, Record<string, never>>;

// The schema carries tldraw's editor-facing TLStoreProps type; the engine
// supplies its own props, so narrow the generic here at the boundary.
const schema = canvasSchema as unknown as StoreSchema<TLRecord, Record<string, never>>;

export function createCanvasStore(): CanvasStore {
  return new Store({ schema, props: {} });
}
