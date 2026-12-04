import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  cameraCenteredOn,
  fitBounds,
  pageToViewport,
  panByViewport,
  viewportToPage,
  visiblePageBounds,
  zoomAtViewportPoint,
} from "../../src/engine/model/camera.ts";

test("page and viewport coordinates round-trip", () => {
  const camera = { x: 10, y: 20, z: 2 };
  const page = { x: 5, y: 5 };
  assert.deepEqual(pageToViewport(camera, page), { x: -10, y: -30 });
  assert.deepEqual(viewportToPage(camera, pageToViewport(camera, page)), page);
});

test("zooming keeps the viewport anchor over the same page point", () => {
  const camera = { x: 10, y: 20, z: 2 };
  const anchor = { x: 100, y: 50 };
  const page = viewportToPage(camera, anchor);
  const zoomed = zoomAtViewportPoint(camera, anchor, 4);
  assert.equal(zoomed.z, 4);
  assert.deepEqual(viewportToPage(zoomed, anchor), page);
});

test("zoom is clamped", () => {
  assert.equal(zoomAtViewportPoint({ x: 0, y: 0, z: 1 }, { x: 0, y: 0 }, 100).z, MAX_ZOOM);
  assert.equal(zoomAtViewportPoint({ x: 0, y: 0, z: 1 }, { x: 0, y: 0 }, 0.001).z, MIN_ZOOM);
});

test("panning moves in page units", () => {
  assert.deepEqual(panByViewport({ x: 10, y: 20, z: 2 }, { x: 20, y: 10 }), {
    x: 0,
    y: 15,
    z: 2,
  });
});

test("fitBounds centres and fits the box", () => {
  const fitted = fitBounds({ x: 0, y: 0, w: 100, h: 100 }, { w: 500, h: 500 });
  assert.equal(fitted.z, 5);
  assert.deepEqual(pageToViewport(fitted, { x: 50, y: 50 }), { x: 250, y: 250 });
});

test("visiblePageBounds converts the canvas size to page units", () => {
  assert.deepEqual(visiblePageBounds({ x: 10, y: 20, z: 2 }, { w: 800, h: 600 }), {
    x: 10,
    y: 20,
    w: 400,
    h: 300,
  });
});

test("centring the camera puts the chosen page point in the middle of the viewport", () => {
  const camera = { x: 100, y: 50, z: 2 };
  const clicked = { x: 400, y: 300 };
  const next = cameraCenteredOn(camera, clicked, { w: 1000, h: 600 });

  assert.equal(next.z, camera.z);
  assert.deepEqual(viewportToPage(next, { x: 500, y: 300 }), clicked);
});
