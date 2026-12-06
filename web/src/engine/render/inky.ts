import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import type { Point } from "../model/geometry.ts";

// Hand-drawn ("draw" dash) outlines, generated with rough.js like the
// reference. The seed comes from the shape id, so a shape keeps the same
// sketch between renders and when it is panned or zoomed.

const generator = rough.generator();

const ROUGH: Options = {
  roughness: 1.2,
  bowing: 1.1,
  preserveVertices: false,
  disableMultiStroke: false,
};

function seedFor(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index++)
    hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  return hash >>> 0;
}

function options(seed: string, strokeWidth: number): Options {
  return { ...ROUGH, seed: seedFor(seed), strokeWidth, stroke: "#000000" };
}

function strokePaths(drawable: Drawable): string[] {
  return drawable.sets.filter((set) => set.type === "path").map((set) => generator.opsToPath(set));
}

const cache = new Map<string, string[]>();

function cached(key: string, build: () => string[]): string[] {
  const hit = cache.get(key);
  if (hit) return hit;
  const paths = build();
  if (cache.size > 600) cache.clear();
  cache.set(key, paths);
  return paths;
}

const pointKey = (points: Point[]) =>
  points.map((point) => `${Math.round(point.x * 10)},${Math.round(point.y * 10)}`).join(";");

/** Two sketchy strokes tracing a closed polygon. */
export function inkyPolygonPaths(vertices: Point[], seed: string, strokeWidth: number): string[] {
  if (vertices.length < 3) return [];
  return cached(`poly:${seed}:${strokeWidth}:${pointKey(vertices)}`, () =>
    strokePaths(
      generator.polygon(
        vertices.map(({ x, y }) => [x, y]),
        options(seed, strokeWidth),
      ),
    ),
  );
}

/** Two sketchy strokes tracing an ellipse inside the given box. */
export function inkyEllipsePaths(
  w: number,
  h: number,
  seed: string,
  strokeWidth: number,
): string[] {
  return cached(`ellipse:${seed}:${strokeWidth}:${Math.round(w * 10)}x${Math.round(h * 10)}`, () =>
    strokePaths(generator.ellipse(w / 2, h / 2, w, h, options(seed, strokeWidth))),
  );
}

/** One sketchy stroke tracing an arbitrary path, used for arrows and lines. */
export function inkyPathPaths(d: string, seed: string, strokeWidth: number): string[] {
  return cached(`path:${seed}:${strokeWidth}:${d}`, () =>
    strokePaths(
      generator.path(d, {
        ...options(seed, strokeWidth),
        roughness: 1.35,
        disableMultiStroke: true,
      }),
    ),
  );
}
