import assert from "node:assert/strict";
import { test } from "node:test";
import { inkyEllipsePaths, inkyPathPaths, inkyPolygonPaths } from "../../src/engine/render/inky.ts";

test("draw outlines are deterministic sketch strokes", () => {
  const vertices = [
    { x: 0, y: 0 },
    { x: 120, y: 0 },
    { x: 120, y: 80 },
    { x: 0, y: 80 },
  ];
  const first = inkyPolygonPaths(vertices, "shape:test", 3.5);
  const second = inkyPolygonPaths(vertices, "shape:test", 3.5);
  assert.equal(first.length, 1);
  assert.deepEqual(first, second);
  assert.ok(first.every((path) => path.startsWith("M")));
});

test("a different shape id sketches the same geometry differently", () => {
  const vertices = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ];
  assert.notDeepEqual(
    inkyPolygonPaths(vertices, "shape:a", 3.5),
    inkyPolygonPaths(vertices, "shape:b", 3.5),
  );
});

test("ellipses and open paths also get rough strokes", () => {
  assert.equal(inkyEllipsePaths(160, 90, "shape:ellipse", 3.5).length, 1);
  assert.equal(inkyPathPaths("M 0 0 L 100 100", "shape:arrow", 3.5).length, 1);
});
