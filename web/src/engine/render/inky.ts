import type { Point } from "../model/geometry.ts";

// Hand-drawn ("draw" dash) outlines. The wobble is seeded by the shape id so a
// shape keeps the same look between renders, and the result is an ordinary
// anti-aliased stroke rather than a raster displacement filter.

function seededRandom(seed: string): () => number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index++)
    hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
}

const toward = (from: Point, to: Point, distance: number): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return {
    x: from.x + ((to.x - from.x) / length) * distance,
    y: from.y + ((to.y - from.y) / length) * distance,
  };
};

const f = (value: number) => Math.round(value * 100) / 100;

/**
 * A closed polygon with softly rounded, slightly displaced corners whose end
 * runs a little past its start, like a pen stroke closing a shape.
 */
export function inkyPolygonPath(vertices: Point[], seed: string, strokeWidth: number): string {
  if (vertices.length < 3) return "";
  const random = seededRandom(seed);
  let shortest = Infinity;
  for (let index = 0; index < vertices.length; index++) {
    const a = vertices[index]!;
    const b = vertices[(index + 1) % vertices.length]!;
    shortest = Math.min(shortest, Math.hypot(b.x - a.x, b.y - a.y));
  }
  const offset = Math.min(strokeWidth * 0.9, shortest / 12);
  const points = vertices.map((vertex) => ({
    x: vertex.x + random() * offset * 2,
    y: vertex.y + random() * offset * 2,
  }));
  const count = points.length;
  const radius = (index: number) => {
    const current = points[index % count]!;
    const previous = points[(index - 1 + count) % count]!;
    const next = points[(index + 1) % count]!;
    return Math.min(
      strokeWidth * 2,
      Math.hypot(current.x - previous.x, current.y - previous.y) / 3,
      Math.hypot(next.x - current.x, next.y - current.y) / 3,
    );
  };
  const start = toward(points[0]!, points[1]!, radius(0));
  let path = `M ${f(start.x)} ${f(start.y)}`;
  for (let step = 1; step <= count; step++) {
    const current = points[step % count]!;
    const previous = points[step - 1]!;
    const next = points[(step + 1) % count]!;
    const r = radius(step);
    const before = toward(current, previous, r);
    const after = toward(current, next, r);
    path += ` L ${f(before.x)} ${f(before.y)} Q ${f(current.x)} ${f(current.y)} ${f(after.x)} ${f(after.y)}`;
  }
  // Overshoot along the first edge, drifting slightly off the opening stroke.
  const first = points[0]!;
  const second = points[1]!;
  const overshoot = toward(
    first,
    second,
    radius(0) + Math.min(strokeWidth * 4, Math.hypot(second.x - first.x, second.y - first.y) / 4),
  );
  const length = Math.hypot(second.x - first.x, second.y - first.y) || 1;
  const drift = offset * 0.6;
  path += ` L ${f(overshoot.x - ((second.y - first.y) / length) * drift)} ${f(overshoot.y + ((second.x - first.x) / length) * drift)}`;
  return path;
}

/** A wobbly ellipse that closes with a short overlap. */
export function inkyEllipsePath(w: number, h: number, seed: string, strokeWidth: number): string {
  const random = seededRandom(seed);
  const rx = w / 2;
  const ry = h / 2;
  const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  const count = Math.max(16, Math.min(64, Math.round(perimeter / 24)));
  const wobble = Math.min(strokeWidth * 0.8, Math.min(rx, ry) / 10);
  const startAngle = random() * Math.PI;
  // Low-frequency radial wobble: a few seeded harmonics.
  const harmonics = [2, 3].map((frequency) => ({
    frequency,
    amplitude: random() * wobble * 1.6,
    phase: random() * Math.PI * 2,
  }));
  const overlap = Math.ceil(count * 0.05);
  const points: Point[] = [];
  for (let index = 0; index <= count + overlap; index++) {
    const angle = startAngle + (index / count) * Math.PI * 2;
    const drift = (index / count) * wobble * 0.5;
    const offset =
      harmonics.reduce(
        (sum, { frequency, amplitude, phase }) =>
          sum + amplitude * Math.sin(angle * frequency + phase),
        0,
      ) + drift;
    points.push({
      x: rx + Math.cos(angle) * (rx + offset),
      y: ry + Math.sin(angle) * (ry + offset),
    });
  }
  return smoothPath(points);
}

/** Catmull-Rom spline through the points, as cubic Béziers. */
function smoothPath(points: Point[]): string {
  let path = `M ${f(points[0]!.x)} ${f(points[0]!.y)}`;
  for (let index = 0; index < points.length - 1; index++) {
    const p0 = points[Math.max(0, index - 1)]!;
    const p1 = points[index]!;
    const p2 = points[index + 1]!;
    const p3 = points[Math.min(points.length - 1, index + 2)]!;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    path += ` C ${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return path;
}
