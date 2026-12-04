import assert from "node:assert/strict";
import { test } from "node:test";
import { viewportToPage } from "../../src/engine/model/camera.ts";
import {
  cameraCenteredOn,
  fitMinimap,
  minimapToPage,
  minimapWorld,
  pageToMinimap,
} from "../../src/engine/model/minimap.ts";

const MAP = { w: 200, h: 130 };

test("the minimap shows the content and the current viewport with a margin", () => {
  const content = { x: 400, y: 300, w: 800, h: 600 };
  const viewport = { x: 1400, y: 700, w: 1400, h: 900 };
  const world = minimapWorld(content, viewport);

  assert.ok(world.w > 0 && world.h > 0);
  assert.ok(world.x < Math.min(content.x, viewport.x));
  assert.ok(world.y < Math.min(content.y, viewport.y));
  assert.ok(world.x + world.w > Math.max(content.x + content.w, viewport.x + viewport.w));
  assert.ok(world.y + world.h > Math.max(content.y + content.h, viewport.y + viewport.h));
});

test("an empty canvas still has a viewport to show", () => {
  const viewport = { x: -200, y: -100, w: 800, h: 600 };
  const world = minimapWorld(null, viewport);
  const fit = fitMinimap(world, MAP);
  const topLeft = pageToMinimap(fit, { x: viewport.x, y: viewport.y });
  const bottomRight = pageToMinimap(fit, {
    x: viewport.x + viewport.w,
    y: viewport.y + viewport.h,
  });
  assert.ok(topLeft.x > 0 && topLeft.y > 0);
  assert.ok(bottomRight.x < MAP.w && bottomRight.y < MAP.h);
});

test("the world is fitted into the map without distortion and stays inside its bounds", () => {
  const world = { x: -180, y: 40, w: 1200, h: 900 };
  const fit = fitMinimap(world, MAP);

  const topLeft = pageToMinimap(fit, { x: world.x, y: world.y });
  const bottomRight = pageToMinimap(fit, { x: world.x + world.w, y: world.y + world.h });

  const fillsWidth = Math.abs(topLeft.x) < 1e-9 && Math.abs(bottomRight.x - MAP.w) < 1e-9;
  const fillsHeight = Math.abs(topLeft.y) < 1e-9 && Math.abs(bottomRight.y - MAP.h) < 1e-9;
  assert.ok(fillsWidth || fillsHeight);
  assert.ok(topLeft.x >= 0 && bottomRight.x <= MAP.w + 1e-9);
  assert.ok(topLeft.y >= 0 && bottomRight.y <= MAP.h + 1e-9);
  assert.ok(Math.abs(bottomRight.x - topLeft.x - world.w * fit.scale) < 1e-9);
  assert.ok(Math.abs(bottomRight.y - topLeft.y - world.h * fit.scale) < 1e-9);
});

test("map and page coordinates round-trip", () => {
  const world = minimapWorld({ x: -500, y: -250, w: 500, h: 250 }, { x: 0, y: 0, w: 300, h: 200 });
  const fit = fitMinimap(world, MAP);
  for (const point of [
    { x: -500, y: -250 },
    { x: 0, y: 0 },
    { x: 123.5, y: -42 },
  ]) {
    const roundTrip = minimapToPage(fit, pageToMinimap(fit, point));
    assert.ok(Math.abs(roundTrip.x - point.x) < 1e-6);
    assert.ok(Math.abs(roundTrip.y - point.y) < 1e-6);
  }
});

test("centring the camera puts the chosen page point in the middle of the viewport", () => {
  const camera = { x: 100, y: 50, z: 2 };
  const clicked = { x: 400, y: 300 };
  const next = cameraCenteredOn(camera, clicked, { w: 1000, h: 600 });

  assert.equal(next.z, camera.z);
  assert.deepEqual(viewportToPage(next, { x: 500, y: 300 }), clicked);
});
