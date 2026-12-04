import assert from "node:assert/strict";
import { test } from "node:test";
import { PageRecordType, type TLPageId } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import { createCanvasStore } from "../../src/engine/model/store.ts";

test("the store accepts records from the shared schema", () => {
  const store = createCanvasStore();
  const page = PageRecordType.create({
    id: "page:store-test" as TLPageId,
    name: "Store test",
    index: "a2" as IndexKey,
  });
  store.put([page]);
  assert.equal(store.get(page.id)?.id, page.id);
  store.dispose();
});

test("remote changes can be applied without entering user history", () => {
  const store = createCanvasStore();
  const page = PageRecordType.create({
    id: "page:remote-test" as TLPageId,
    name: "Remote test",
    index: "a3" as IndexKey,
  });
  store.mergeRemoteChanges(() => store.put([page]));
  assert.equal(store.get(page.id)?.id, page.id);
  store.dispose();
});
