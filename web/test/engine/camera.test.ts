import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  cameraCenteredOn,
  fitBounds,
  fitCamera,
  interpolateCamera,
  pageToViewport,
  panByViewport,
  viewportToPage,
  visiblePageBounds,
  zoomAtViewportPoint,
  zoomCameraTo,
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

test("fitCamera returns null when there is nothing to fit", () => {
  assert.equal(fitCamera(null, { w: 800, h: 600 }, 48), null);
});

test("fitCamera keeps the box inside the padded viewport", () => {
  const box = { x: -20, y: 40, w: 300, h: 100 };
  const camera = fitCamera(box, { w: 800, h: 600 }, 48);
  assert.ok(camera);
  const nw = pageToViewport(camera, { x: box.x, y: box.y });
  const se = pageToViewport(camera, { x: box.x + box.w, y: box.y + box.h });
  assert.ok(nw.x >= 47.9 && nw.y >= 47.9, JSON.stringify(nw));
  assert.ok(se.x <= 752.1 && se.y <= 552.1, JSON.stringify(se));
});

test("zooming to 100% keeps the centred page point in place", () => {
  const camera = { x: 1200, y: -400, z: 2.4 };
  const before = viewportToPage(camera, { x: 500, y: 300 });
  const after = zoomCameraTo(camera, { w: 1000, h: 600 }, 1);
  assert.equal(after.z, 1);
  assert.deepEqual(viewportToPage(after, { x: 500, y: 300 }), before);
});

test("interpolating a camera lands exactly on both ends", () => {
  const from = { x: 10, y: 20, z: 0.5 };
  const to = { x: 200, y: -80, z: 3 };
  const viewport = { w: 800, h: 600 };
  assert.deepEqual(interpolateCamera(from, to, 0, viewport), from);
  assert.deepEqual(interpolateCamera(from, to, 1, viewport), to);
  assert.deepEqual(interpolateCamera(from, to, -1, viewport), from);
  assert.deepEqual(interpolateCamera(from, to, 2, viewport), to);
});

test("interpolating a camera keeps the centre between the two cameras", () => {
  const from = { x: 0, y: 0, z: 1 };
  const to = { x: 400, y: 200, z: 4 };
  const viewport = { w: 800, h: 600 };
  const pageAt = (camera: { x: number; y: number; z: number }) =>
    viewportToPage(camera, { x: 400, y: 300 });
  const a = pageAt(from);
  const b = pageAt(to);
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const camera = interpolateCamera(from, to, t, viewport);
    const centre = pageAt(camera);
    const span = { x: b.x - a.x, y: b.y - a.y };
    const offset = { x: centre.x - a.x, y: centre.y - a.y };
    const along = (offset.x * span.x + offset.y * span.y) / (span.x * span.x + span.y * span.y);
    assert.ok(along > 0 && along < 1, `t=${t} along=${along}`);
    assert.ok(camera.z > 1 && camera.z < 4, `t=${t} z=${camera.z}`);
  }
});

test("interpolating a camera front-loads the movement", () => {
  const viewport = { w: 800, h: 600 };
  const from = { x: 0, y: 0, z: 1 };
  const to = { x: 800, y: 0, z: 1 };
  const pageAt = (camera: { x: number; y: number; z: number }) =>
    viewportToPage(camera, { x: 400, y: 300 });
  const halfway = pageAt(interpolateCamera(from, to, 0.5, viewport));
  // Ease-out: at half the time the centre has already covered most of the path.
  assert.ok(halfway.x > pageAt(from).x + (pageAt(to).x - pageAt(from).x) * 0.6);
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
