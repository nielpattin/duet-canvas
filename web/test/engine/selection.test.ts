import assert from "node:assert/strict";
import { test } from "node:test";
import { SelectionState } from "../../src/engine/model/selection.ts";

test("selection deduplicates and clearing also stops editing", () => {
  const selection = new SelectionState();
  selection.select(["shape:a", "shape:b", "shape:a"]);
  assert.deepEqual(selection.selectedIds.get(), ["shape:a", "shape:b"]);
  selection.edit("shape:a");
  selection.clear();
  assert.deepEqual(selection.selectedIds.get(), []);
  assert.equal(selection.editingId.get(), null);
});

test("hover and edit are independent atoms", () => {
  const selection = new SelectionState();
  selection.hover("shape:a");
  selection.edit("shape:b");
  assert.equal(selection.hoveredId.get(), "shape:a");
  assert.equal(selection.editingId.get(), "shape:b");
  selection.hover(null);
  assert.equal(selection.hoveredId.get(), null);
});
