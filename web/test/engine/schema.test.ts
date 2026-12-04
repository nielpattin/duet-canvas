import assert from "node:assert/strict";
import { test } from "node:test";
import { schema as serverSchema } from "../../../server/src/mediaCard.ts";
import { canvasSchema } from "../../src/engine/model/schema.ts";

test("the web and server schemas serialize identically", () => {
  assert.deepEqual(canvasSchema.serialize(), serverSchema.serialize());
});

test("media-card is registered with the web schema", () => {
  const serialized = canvasSchema.serialize();
  assert.equal(serialized.schemaVersion, 2);
  assert.ok("sequences" in serialized);
  assert.ok(serialized.sequences["com.tldraw.shape.media-card"] !== undefined);
});
