import { atom } from "@tldraw/state";

// Selection is per editor, not per page. The page switch later saves/restores
// these atoms from the session; the store stays document-only.
export class SelectionState {
  readonly selectedIds = atom<string[]>("selectedShapeIds", []);
  readonly hoveredId = atom<string | null>("hoveredShapeId", null);
  readonly editingId = atom<string | null>("editingShapeId", null);

  select(ids: Iterable<string>) {
    this.selectedIds.set([...new Set(ids)]);
  }

  clear() {
    this.selectedIds.set([]);
    this.editingId.set(null);
  }

  hover(id: string | null) {
    this.hoveredId.set(id);
  }

  edit(id: string | null) {
    this.editingId.set(id);
  }
}
