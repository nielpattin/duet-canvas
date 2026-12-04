import assert from "node:assert/strict";
import { test } from "node:test";
import { PageRecordType, type TLPageId } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import type { RecordsDiff } from "@tldraw/store";
import type { TLRecord } from "@tldraw/tlschema";
import { HistoryManager } from "../../src/engine/model/history.ts";

function pageDiff(): RecordsDiff<TLRecord> {
  const page = PageRecordType.create({
    id: "page:history" as TLPageId,
    name: "History",
    index: "a2" as IndexKey,
  });
  return { added: { [page.id]: page }, updated: {}, removed: {} };
}

test("undo applies the reverse diff and redo applies the original", () => {
  const history = new HistoryManager();
  const diff = pageDiff();
  history.record(diff);
  assert.equal(history.canUndo, true);
  assert.equal(history.canRedo, false);

  const id = "page:history" as TLPageId;
  const applied: RecordsDiff<TLRecord>[] = [];
  assert.equal(
    history.undo((next) => applied.push(next)),
    true,
  );
  assert.ok(applied[0]?.removed[id]);
  assert.equal(applied[0]?.added[id], undefined);
  assert.equal(history.canRedo, true);

  assert.equal(
    history.redo((next) => applied.push(next)),
    true,
  );
  assert.ok(applied[1]?.added[id]);
});

test("a new entry clears redo and empty diffs are ignored", () => {
  const history = new HistoryManager();
  history.record(pageDiff());
  history.undo(() => {});
  assert.equal(history.canRedo, true);
  history.record(pageDiff());
  assert.equal(history.canRedo, false);
  history.record({ added: {}, updated: {}, removed: {} });
  assert.equal(history.canUndo, true);
});
