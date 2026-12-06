import assert from "node:assert/strict";
import { test } from "node:test";
import type { IndexKey } from "@tldraw/utils";
import { circleArc, circleThrough } from "../../src/engine/geometry/arrow.ts";
import { createArrow } from "../../src/engine/interaction/arrow.ts";

const a = { x: 200, y: 165 };
const b = { x: 540, y: 165 };
const middle = { x: 370, y: 233 };
const circle = circleThrough(a, b, middle)!;

test("the reference curve is a circle through the centres and the bend point", () => {
  assert.ok(circle);
  assert.ok(Math.abs(circle.x - 370) < 1e-9);
  assert.ok(Math.abs(circle.y + 13.5) < 1e-9);
  assert.ok(Math.abs(circle.r - 246.5) < 1e-9);
});

test("the line style reaches newly created arrows", () => {
  const plain = createArrow(
    { x: 0, y: 0 },
    { x: 100, y: 100 },
    undefined,
    undefined,
    "page:page",
    "a1" as IndexKey,
  );
  const elbow = createArrow(
    { x: 0, y: 0 },
    { x: 100, y: 100 },
    undefined,
    undefined,
    "page:page",
    "a1" as IndexKey,
    { kind: "elbow" },
  );
  assert.equal((plain.shape.props as { kind?: string }).kind, "arc");
  assert.equal((elbow.shape.props as { kind?: string }).kind, "elbow");
});

test("the arc runs from the first point to the last through the bend", () => {
  const arc = circleArc(circle, a, b, middle, 40);
  assert.ok(Math.hypot(arc[0]!.x - a.x, arc[0]!.y - a.y) < 1e-6);
  assert.ok(Math.hypot(arc.at(-1)!.x - b.x, arc.at(-1)!.y - b.y) < 1e-6);
  assert.ok(arc.some((point) => Math.hypot(point.x - middle.x, point.y - middle.y) < 15));
  assert.ok(arc.every((point) => point.y >= a.y - 1e-6));
});
