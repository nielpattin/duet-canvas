import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_IMAGE_BYTES,
  imageUploadProblem,
  isPixelArt,
  pixelationFor,
} from "../../src/engine/model/image.ts";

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

test("the four image types are accepted", () => {
  for (const type of ["image/png", "image/jpeg", "image/gif", "image/webp"])
    assert.equal(imageUploadProblem({ type, size: 1024 }), null);
});

test("other file types are rejected", () => {
  assert.equal(
    imageUploadProblem({ type: "image/svg+xml", size: 1024 }),
    "Only PNG, JPEG, GIF and WebP images can be added.",
  );
});

test("images over 25 MB are rejected", () => {
  const problem = imageUploadProblem({ type: "image/png", size: 26 * 1024 * 1024 });
  assert.ok(problem?.includes("26.0 MB"));
  assert.ok(problem?.includes("25 MB"));
});

test("an image exactly at the limit is accepted", () => {
  assert.equal(imageUploadProblem({ type: "image/png", size: MAX_IMAGE_BYTES }), null);
});

test("an explicit pixelated image is forced on", () => {
  assert.equal(
    pixelationFor({ pixelated: true }, { w: 1200, h: 800 }, { w: 500, h: 333 }),
    "force",
  );
});

test("an explicit smooth image stays smooth", () => {
  assert.equal(pixelationFor({ pixelated: false }, { w: 64, h: 64 }, { w: 64, h: 64 }), "smooth");
});

test("without a preference the pixel-art heuristic decides", () => {
  assert.equal(pixelationFor({}, { w: 64, h: 64 }, { w: 64, h: 64 }), "auto");
  assert.equal(pixelationFor({}, { w: 1200, h: 800 }, { w: 500, h: 333 }), "smooth");
});
