import assert from "node:assert/strict";
import { test } from "node:test";
import type { IndexKey } from "@tldraw/utils";
import { indexBetween, nextIndexAfter } from "../../src/engine/model/indexing.ts";

test("the next index follows the highest existing index", () => {
  assert.ok(nextIndexAfter([]) > "a0");
  assert.ok(nextIndexAfter(["a1", "a3", "a2"] as IndexKey[]) > "a3");
});

test("an index can be placed between two indices", () => {
  const between = indexBetween("a1" as IndexKey, "a3" as IndexKey);
  assert.ok(between > "a1");
  assert.ok(between < "a3");
});
