import assert from "node:assert/strict";
import { test } from "node:test";
import { FONT_NAMES, fontFamily } from "../../src/engine/render/fonts.ts";

test("every reference font has its own stack", () => {
  assert.deepEqual([...FONT_NAMES], ["draw", "sans", "serif", "mono"]);
  assert.match(fontFamily("draw"), /Shantell Sans/);
  assert.match(fontFamily("sans"), /IBM Plex Sans/);
  assert.match(fontFamily("serif"), /IBM Plex Serif/);
  assert.match(fontFamily("mono"), /IBM Plex Mono/);
});

test("an unknown or missing font falls back to draw", () => {
  assert.equal(fontFamily(undefined), fontFamily("draw"));
  assert.equal(fontFamily("comic"), fontFamily("draw"));
});
