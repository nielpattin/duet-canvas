import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resizeBox,
  resizeShapes,
  rotateShapes,
  snapOffset,
} from "../../src/engine/interaction/transform.ts";
import type { TLShape } from "@tldraw/tlschema";

test("resizeBox moves the dragged corner and clamps the minimum", () => {
  assert.deepEqual(resizeBox({ x: 0, y: 0, w: 100, h: 50 }, "se", { x: 150, y: 80 }), {
    x: 0,
    y: 0,
    w: 150,
    h: 80,
  });
  assert.deepEqual(resizeBox({ x: 0, y: 0, w: 100, h: 50 }, "nw", { x: 20, y: 10 }), {
    x: 20,
    y: 10,
    w: 80,
    h: 40,
  });
  assert.equal(resizeBox({ x: 0, y: 0, w: 100, h: 50 }, "se", { x: 0, y: 0 }).w, 10);
});

test("edge handles move one side only", () => {
  const box = { x: 0, y: 0, w: 100, h: 50 };
  assert.deepEqual(resizeBox(box, "e", { x: 140, y: 80 }), { x: 0, y: 0, w: 140, h: 50 });
  assert.deepEqual(resizeBox(box, "w", { x: -10, y: 90 }), { x: -10, y: 0, w: 110, h: 50 });
  assert.deepEqual(resizeBox(box, "n", { x: 40, y: -20 }), { x: 0, y: -20, w: 100, h: 70 });
  assert.deepEqual(resizeBox(box, "s", { x: 30, y: 90 }), { x: 0, y: 0, w: 100, h: 90 });
});

test("resizeShapes scales shape boxes and geometry props", () => {
  const shape = {
    id: "shape:test",
    type: "geo",
    x: 10,
    y: 20,
    props: { w: 100, h: 50 },
  } as unknown as TLShape;
  const [next] = resizeShapes(
    [{ shape, bounds: { x: 10, y: 20, w: 100, h: 50 } }],
    { x: 10, y: 20, w: 100, h: 50 },
    { x: 10, y: 20, w: 200, h: 100 },
  );
  const props = next?.props as { w: number; h: number };
  assert.equal(props.w, 200);
  assert.equal(props.h, 100);
});

test("rotateShapes adds the angle and snapOffset picks the nearest edge", () => {
  const shape = {
    id: "shape:test",
    type: "geo",
    x: 0,
    y: 0,
    rotation: 0.1,
    props: {},
  } as unknown as TLShape;
  assert.equal(rotateShapes([shape], 0.2)[0]!.rotation, 0.30000000000000004);
  assert.deepEqual(
    snapOffset({ x: 0, y: 0, w: 20, h: 20 }, [{ x: 40, y: 0, w: 20, h: 20 }], 18, 0, 4),
    { dx: 20, dy: 0 },
  );
});
