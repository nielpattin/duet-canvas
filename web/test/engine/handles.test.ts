import assert from "node:assert/strict";
import { test } from "node:test";
import { getSelectionHandle } from "../../src/engine/model/handles.ts";

// A 200 x 100 box whose nw corner sits at (100, 100).
const box = { x: 100, y: 100, w: 200, h: 100 };

test("the corners are grabbed", () => {
  assert.equal(getSelectionHandle(box, { x: 101, y: 99 }, 1), "nw");
  assert.equal(getSelectionHandle(box, { x: 299, y: 201 }, 1), "se");
  assert.equal(getSelectionHandle(box, { x: 301, y: 99 }, 1), "ne");
  assert.equal(getSelectionHandle(box, { x: 99, y: 201 }, 1), "sw");
});

test("the edge handles resize in one direction", () => {
  assert.equal(getSelectionHandle(box, { x: 200, y: 99 }, 1), "n");
  assert.equal(getSelectionHandle(box, { x: 200, y: 201 }, 1), "s");
  assert.equal(getSelectionHandle(box, { x: 99, y: 150 }, 1), "w");
  assert.equal(getSelectionHandle(box, { x: 301, y: 150 }, 1), "e");
});

test("the whole edge resizes, not just its middle", () => {
  assert.equal(getSelectionHandle(box, { x: 125, y: 101 }, 1), "n");
  assert.equal(getSelectionHandle(box, { x: 275, y: 199 }, 1), "s");
  assert.equal(getSelectionHandle(box, { x: 101, y: 125 }, 1), "w");
  assert.equal(getSelectionHandle(box, { x: 299, y: 175 }, 1), "e");
});

test("a little inside the edge is still a move", () => {
  assert.equal(getSelectionHandle(box, { x: 140, y: 108 }, 1), null);
});

test("the edge band is measured on screen", () => {
  const justAbove = { x: 140, y: box.y - 5 };
  assert.equal(getSelectionHandle(box, justAbove, 1), "n");
  assert.equal(getSelectionHandle(box, justAbove, 2), null);
});

test("the corner wins next to an edge handle", () => {
  assert.equal(getSelectionHandle(box, { x: 106, y: 104 }, 1), "nw");
});

test("there is no handle above the middle of the top edge", () => {
  assert.equal(getSelectionHandle(box, { x: 200, y: box.y - 24 }, 1), null);
});

test("just outside a corner offers rotation", () => {
  assert.equal(getSelectionHandle(box, { x: 116, y: 84 }, 1), "rotate");
  assert.equal(getSelectionHandle(box, { x: 316, y: 216 }, 1), "rotate");
  assert.equal(getSelectionHandle(box, { x: 84, y: 216 }, 1), "rotate");
});

test("inside the shape near a corner is not rotation", () => {
  assert.equal(getSelectionHandle(box, { x: 116, y: 116 }, 1), null);
  assert.equal(getSelectionHandle(box, { x: 284, y: 184 }, 1), null);
});

test("the rotation ring only reaches so far outside the corner", () => {
  assert.equal(getSelectionHandle(box, { x: 100, y: 60 }, 1), null);
  assert.equal(getSelectionHandle(box, { x: 140, y: 60 }, 1), null);
});

test("handle zones are measured on screen, so they shrink as you zoom in", () => {
  const justOutside = { x: box.x - 14, y: box.y - 14 };
  assert.equal(getSelectionHandle(box, justOutside, 1), "rotate");
  assert.equal(getSelectionHandle(box, justOutside, 2), null);
});

test("a point beyond the edge resizes it instead of rotating", () => {
  // Straight out from the nw corner along the top edge, still outside the box.
  assert.equal(getSelectionHandle(box, { x: 130, y: 96 }, 1), "n");
});
