import assert from "node:assert/strict";
import { test } from "node:test";
import {
  boxContains,
  boxIntersects,
  expandBox,
  uniteBoxes,
} from "../../src/engine/model/geometry.ts";

test("boxes intersect only when their areas overlap", () => {
  assert.equal(boxIntersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }), true);
  assert.equal(boxIntersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false);
});

test("boxes expand symmetrically", () => {
  assert.deepEqual(expandBox({ x: 10, y: 10, w: 20, h: 20 }, 5), { x: 5, y: 5, w: 30, h: 30 });
});

test("box unions cover both inputs", () => {
  assert.deepEqual(uniteBoxes({ x: 10, y: 10, w: 10, h: 10 }, { x: 0, y: 20, w: 5, h: 5 }), {
    x: 0,
    y: 10,
    w: 20,
    h: 15,
  });
});

test("box containment includes the edge", () => {
  const box = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(boxContains(box, { x: 10, y: 10 }), true);
  assert.equal(boxContains(box, { x: 11, y: 5 }), false);
});
