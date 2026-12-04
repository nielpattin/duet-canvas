import assert from "node:assert/strict";
import test from "node:test";
import { isPixelArt } from "../../src/engine/model/image.ts";

test("a small image shown at its natural size is pixel art", () => {
  assert.equal(isPixelArt({ w: 64, h: 64 }, { w: 64, h: 64 }), true);
});

test("a small image scaled down stays smooth", () => {
  assert.equal(isPixelArt({ w: 64, h: 64 }, { w: 32, h: 32 }), false);
});

test("a small image enlarged beyond its source is pixel art", () => {
  assert.equal(isPixelArt({ w: 96, h: 80 }, { w: 400, h: 333 }), true);
});

test("a photo-sized image stays smooth even when enlarged", () => {
  assert.equal(isPixelArt({ w: 1200, h: 800 }, { w: 2400, h: 1600 }), false);
});

test("unknown source dimensions are not treated as pixel art", () => {
  assert.equal(isPixelArt({ w: 0, h: 0 }, { w: 64, h: 64 }), false);
});
