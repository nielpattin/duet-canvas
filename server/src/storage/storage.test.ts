import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { PageRecordType, type TLPageId } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import { SQLiteSyncStorage } from "./storage.ts";

function makeStorage() {
  const dir = mkdtempSync(join(tmpdir(), "canvas-storage-"));
  const db = new DatabaseSync(join(dir, "canvas.db"));
  const storage = new SQLiteSyncStorage(db);
  return { dir, db, storage };
}

function cleanup(dir: string, db: DatabaseSync) {
  db.close();
  rmSync(dir, { recursive: true, force: true });
}

test("a fresh database gets the default document and page", (t) => {
  const { dir, db, storage } = makeStorage();
  t.after(() => cleanup(dir, db));

  assert.equal(storage.getClock(), 0);
  const page = storage.transaction((txn) => txn.get("page:page")).result;
  assert.equal(page?.id, "page:page");
  assert.equal(page?.typeName, "page");
  assert.equal((page as { name?: string }).name, "Page 1");
  const snapshot = storage.getSnapshot();
  assert.equal(snapshot.documentClock, 0);
  assert.equal(snapshot.documents.length, 2);
  assert.equal(snapshot.schema.schemaVersion, 2);
});

test("a write increments the clock once and is visible in the change feed", (t) => {
  const { dir, db, storage } = makeStorage();
  t.after(() => cleanup(dir, db));
  const page = PageRecordType.create({
    id: "page:test" as TLPageId,
    name: "Test",
    index: "a2" as IndexKey,
  });

  const secondPage = PageRecordType.create({
    id: "page:test-2" as TLPageId,
    name: "Test 2",
    index: "a3" as IndexKey,
  });
  const result = storage.transaction((txn) => {
    txn.set(page.id, page);
    txn.set(secondPage.id, secondPage);
    return txn.get(page.id);
  });
  assert.equal(result.didChange, true);
  assert.equal(result.documentClock, 1);
  assert.equal(result.result?.id, page.id);

  const changes = storage.transaction((txn) => txn.getChangesSince(0)).result;
  assert.equal(changes?.wipeAll, false);
  assert.equal(Object.keys(changes?.diff.puts ?? {}).length, 2);
  assert.equal(storage.transaction((txn) => txn.getChangesSince(1)).result, undefined);
});

test("a delete is tombstoned and appears in the change feed", (t) => {
  const { dir, db, storage } = makeStorage();
  t.after(() => cleanup(dir, db));
  const page = PageRecordType.create({
    id: "page:delete-me" as TLPageId,
    name: "Delete",
    index: "a2" as IndexKey,
  });
  storage.transaction((txn) => txn.set(page.id, page));
  storage.transaction((txn) => txn.delete(page.id));

  const changes = storage.transaction((txn) => txn.getChangesSince(1)).result;
  assert.deepEqual(changes?.diff.deletes, [page.id]);
  assert.equal(storage.transaction((txn) => txn.get(page.id)).result, undefined);
});

test("a stale clock gets a full wipe", (t) => {
  const { dir, db, storage } = makeStorage();
  t.after(() => cleanup(dir, db));
  const changes = storage.transaction((txn) => txn.getChangesSince(-1)).result;
  assert.equal(changes?.wipeAll, true);
  assert.ok(changes?.diff.puts["page:page"]);
  assert.deepEqual(changes?.diff.deletes, []);
});

test("records survive reopening the database", (t) => {
  const { dir, db, storage } = makeStorage();
  const page = PageRecordType.create({
    id: "page:persisted" as TLPageId,
    name: "Persisted",
    index: "a2" as IndexKey,
  });
  storage.transaction((txn) => txn.set(page.id, page));
  db.close();

  const reopened = new DatabaseSync(join(dir, "canvas.db"));
  t.after(() => cleanup(dir, reopened));
  const second = new SQLiteSyncStorage(reopened);
  const found = second.transaction((txn) => txn.get(page.id)).result;
  assert.equal(found?.id, page.id);
  assert.equal(second.getClock(), 1);
});

test("async transaction callbacks are rejected", (t) => {
  const { dir, db, storage } = makeStorage();
  t.after(() => cleanup(dir, db));
  assert.throws(
    () => storage.transaction(async (txn) => txn.get("page:page")),
    /must be synchronous/,
  );
});
