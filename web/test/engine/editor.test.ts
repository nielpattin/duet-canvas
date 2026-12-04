import assert from "node:assert/strict";
import { test } from "node:test";
import { createPage, sortedPages } from "../../src/engine/model/page.ts";
import { createCanvasStore } from "../../src/engine/model/store.ts";
import { CanvasEditor } from "../../src/engine/editor.ts";

test("editor transactions feed undo and redo", () => {
  const store = createCanvasStore();
  const editor = new CanvasEditor(store);
  const page = createPage(store, "Existing");
  editor.currentPageId.set(page.id);

  const diff = editor.run(() => {
    store.put([
      {
        ...page,
        id: "page:transaction" as typeof page.id,
        name: "In a transaction",
      },
    ]);
  });
  assert.equal(Object.keys(diff.added).length, 1);
  assert.equal(editor.history.canUndo, true);

  assert.equal(editor.undo(), true);
  assert.equal(
    sortedPages(store).some((record) => record.id === "page:transaction"),
    false,
  );
  assert.equal(editor.redo(), true);
  assert.equal(
    sortedPages(store).some((record) => record.id === "page:transaction"),
    true,
  );
  store.dispose();
});

test("an editor starts on the first page in index order", () => {
  const store = createCanvasStore();
  createPage(store, "First");
  createPage(store, "Second");
  const editor = new CanvasEditor(store);
  assert.equal(editor.currentPageId.get(), sortedPages(store)[0]!.id);
  store.dispose();
});

test("store side effects run inside an editor transaction", () => {
  const store = createCanvasStore();
  const page = createPage(store, "Side effects");
  const deleted: string[] = [];
  store.sideEffects.registerAfterDeleteHandler("page", (record) => deleted.push(record.id));
  const editor = new CanvasEditor(store);
  editor.run(() => store.remove([page.id]));
  assert.deepEqual(deleted, [page.id]);
  assert.equal(editor.history.canUndo, true);
  store.dispose();
});
