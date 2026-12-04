import type { Point } from "../model/geometry.ts";

// Measurements from the reference renderer (parity/SPIKE_ARROW.md).
export const ARROW_HEAD_LENGTH = 9.0933;
export const ARROW_HEAD_HALF_WIDTH = 5.25;
export const ARROW_TERMINAL_GAP = 13.5;

/** How far a bound arrow terminal stops short of the target bounds. */
export function terminalPoint(edge: Point, toward: Point, hasArrowhead: boolean): Point {
  if (!hasArrowhead) return edge;
  const dx = edge.x - toward.x;
  const dy = edge.y - toward.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return edge;
  return {
    x: edge.x - (dx / length) * ARROW_TERMINAL_GAP,
    y: edge.y - (dy / length) * ARROW_TERMINAL_GAP,
  };
}

/** Open chevron arrowhead, matching the reference's two-stroke head. */
export function arrowheadPath(tip: Point, from: Point): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const baseX = tip.x - ux * ARROW_HEAD_LENGTH;
  const baseY = tip.y - uy * ARROW_HEAD_LENGTH;
  const nx = uy * ARROW_HEAD_HALF_WIDTH;
  const ny = -ux * ARROW_HEAD_HALF_WIDTH;
  return `M ${baseX + nx} ${baseY + ny} L ${tip.x} ${tip.y} L ${baseX - nx} ${baseY - ny}`;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export function circleThrough(a: Point, b: Point, c: Point): Circle | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-6) return null;
  const aa = a.x * a.x + a.y * a.y;
  const bb = b.x * b.x + b.y * b.y;
  const cc = c.x * c.x + c.y * c.y;
  const x = (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / d;
  const y = (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / d;
  const r = Math.hypot(a.x - x, a.y - y);
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r > 0
    ? { x, y, r }
    : null;
}

export function circleArc(center: Circle, a: Point, b: Point, c: Point, segments = 32): Point[] {
  const angle = (point: Point) => Math.atan2(point.y - center.y, point.x - center.x);
  const norm = (value: number) => ((value % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const angleA = angle(a);
  const angleB = angle(b);
  const angleC = angle(c);
  const ccw = norm(angleB - angleA);
  const ccwC = norm(angleC - angleA);
  const direction = ccwC <= ccw ? 1 : -1;
  const sweep = direction > 0 ? ccw : Math.PI * 2 - ccw;
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = angleA + (direction * (sweep * i)) / segments;
    points.push({
      x: center.x + Math.cos(theta) * center.r,
      y: center.y + Math.sin(theta) * center.r,
    });
  }
  return points;
}
