import assert from "node:assert/strict";
import { test } from "node:test";
import { createPage, sortedPages, topLevelShapes } from "../../src/engine/model/page.ts";
import { createCanvasStore } from "../../src/engine/model/store.ts";

test("pages are created in index order", () => {
  const store = createCanvasStore();
  const first = createPage(store, "First");
  const second = createPage(store, "Second");
  assert.deepEqual(
    sortedPages(store).map((page) => page.name),
    ["First", "Second"],
  );
  assert.ok(first.index < second.index);
  store.dispose();
});

test("a page has no top-level shapes until records are added", () => {
  const store = createCanvasStore();
  const page = createPage(store, "Empty");
  assert.deepEqual(topLevelShapes(store, page.id), []);
  store.dispose();
});
