import type { Point } from '../model/geometry.ts'

// Measurements from the reference renderer (parity/SPIKE_ARROW.md).
export const ARROW_HEAD_LENGTH = 9.0933
export const ARROW_HEAD_HALF_WIDTH = 5.25
export const ARROW_TERMINAL_GAP = 13.5

/** How far a bound arrow terminal stops short of the target bounds. */
export function terminalPoint(edge: Point, toward: Point, hasArrowhead: boolean): Point {
	if (!hasArrowhead) return edge
	const dx = edge.x - toward.x
	const dy = edge.y - toward.y
	const length = Math.hypot(dx, dy)
	if (length === 0) return edge
	return {
		x: edge.x - (dx / length) * ARROW_TERMINAL_GAP,
		y: edge.y - (dy / length) * ARROW_TERMINAL_GAP,
	}
}

/** Open chevron arrowhead, matching the reference's two-stroke head. */
export function arrowheadPath(tip: Point, from: Point): string {
	const dx = tip.x - from.x
	const dy = tip.y - from.y
	const length = Math.hypot(dx, dy) || 1
	const ux = dx / length
	const uy = dy / length
	const baseX = tip.x - ux * ARROW_HEAD_LENGTH
	const baseY = tip.y - uy * ARROW_HEAD_LENGTH
	const nx = uy * ARROW_HEAD_HALF_WIDTH
	const ny = -ux * ARROW_HEAD_HALF_WIDTH
	return `M ${baseX + nx} ${baseY + ny} L ${tip.x} ${tip.y} L ${baseX - nx} ${baseY - ny}`
}

/** A quadratic bow through the chord. The bend is the signed height at the arc midpoint. */
export function bendControl(start: Point, end: Point, bend: number): Point {
	const dx = end.x - start.x
	const dy = end.y - start.y
	const length = Math.hypot(dx, dy) || 1
	const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
	return { x: mid.x - (dy / length) * bend * 2, y: mid.y + (dx / length) * bend * 2 }
}

export function quadraticPoint(start: Point, control: Point, end: Point, t: number): Point {
	const a = (1 - t) * (1 - t)
	const b = 2 * (1 - t) * t
	const c = t * t
	return { x: a * start.x + b * control.x + c * end.x, y: a * start.y + b * control.y + c * end.y }
}

export function distanceToQuadratic(point: Point, start: Point, control: Point, end: Point, samples = 24): number {
	let best = Infinity
	let previous = start
	for (let i = 1; i <= samples; i++) {
		const next = quadraticPoint(start, control, end, i / samples)
		const dx = next.x - previous.x
		const dy = next.y - previous.y
		const lengthSquared = dx * dx + dy * dy || 1
		const t = Math.max(0, Math.min(1, ((point.x - previous.x) * dx + (point.y - previous.y) * dy) / lengthSquared))
		const distance = Math.hypot(point.x - (previous.x + t * dx), point.y - (previous.y + t * dy))
		best = Math.min(best, distance)
		previous = next
	}
	return best
}

export function quadraticBounds(start: Point, control: Point, end: Point): { x: number; y: number; w: number; h: number } {
	let minX = Math.min(start.x, end.x, control.x)
	let maxX = Math.max(start.x, end.x, control.x)
	let minY = Math.min(start.y, end.y, control.y)
	let maxY = Math.max(start.y, end.y, control.y)
	for (let i = 1; i < 16; i++) {
		const point = quadraticPoint(start, control, end, i / 16)
		minX = Math.min(minX, point.x)
		maxX = Math.max(maxX, point.x)
		minY = Math.min(minY, point.y)
		maxY = Math.max(maxY, point.y)
	}
	return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
}

export interface Circle {
	x: number
	y: number
	r: number
}

export function circleThrough(a: Point, b: Point, c: Point): Circle | null {
	const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
	if (Math.abs(d) < 1e-6) return null
	const aa = a.x * a.x + a.y * a.y
	const bb = b.x * b.x + b.y * b.y
	const cc = c.x * c.x + c.y * c.y
	const x = (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / d
	const y = (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / d
	const r = Math.hypot(a.x - x, a.y - y)
	return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r > 0 ? { x, y, r } : null
}

export function circleArc(center: Circle, a: Point, b: Point, c: Point, segments = 32): Point[] {
	const angle = (point: Point) => Math.atan2(point.y - center.y, point.x - center.x)
	const norm = (value: number) => ((value % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
	const angleA = angle(a)
	const angleB = angle(b)
	const angleC = angle(c)
	const ccw = norm(angleB - angleA)
	const ccwC = norm(angleC - angleA)
	const direction = ccwC <= ccw ? 1 : -1
	const sweep = direction > 0 ? ccw : Math.PI * 2 - ccw
	const points: Point[] = []
	for (let i = 0; i <= segments; i++) {
		const theta = angleA + direction * (sweep * i) / segments
		points.push({ x: center.x + Math.cos(theta) * center.r, y: center.y + Math.sin(theta) * center.r })
	}
	return points
}

/** Intersections of a circle with the four edges of a rectangle. */
export function circleRectIntersections(center: Circle, box: { x: number; y: number; w: number; h: number }): Point[] {
	const points: Point[] = []
	const edges: Array<[Point, Point, 'x' | 'y', number]> = [
		[{ x: box.x, y: box.y }, { x: box.x + box.w, y: box.y }, 'y', box.y],
		[{ x: box.x + box.w, y: box.y }, { x: box.x + box.w, y: box.y + box.h }, 'x', box.x + box.w],
		[{ x: box.x + box.w, y: box.y + box.h }, { x: box.x, y: box.y + box.h }, 'y', box.y + box.h],
		[{ x: box.x, y: box.y + box.h }, { x: box.x, y: box.y }, 'x', box.x],
	]
	for (const [from, to, axis, value] of edges) {
		if (axis === 'x') {
			const dx = value - center.x
			if (Math.abs(dx) > center.r) continue
			const dy = Math.sqrt(center.r * center.r - dx * dx)
			for (const y of [center.y - dy, center.y + dy]) {
				if (y >= Math.min(from.y, to.y) && y <= Math.max(from.y, to.y)) points.push({ x: value, y })
			}
		} else {
			const dy = value - center.y
			if (Math.abs(dy) > center.r) continue
			const dx = Math.sqrt(center.r * center.r - dy * dy)
			for (const x of [center.x - dx, center.x + dx]) {
				if (x >= Math.min(from.x, to.x) && x <= Math.max(from.x, to.x)) points.push({ x, y: value })
			}
		}
	}
	return points
}

export function circleEllipseIntersection(
	center: Circle,
	ellipse: { x: number; y: number; w: number; h: number },
	toward: Point
): Point | null {
	const cx = ellipse.x + ellipse.w / 2
	const cy = ellipse.y + ellipse.h / 2
	const rx = ellipse.w / 2
	const ry = ellipse.h / 2
	const at = (theta: number): Point => ({ x: cx + rx * Math.cos(theta), y: cy + ry * Math.sin(theta) })
	const f = (theta: number) => {
		const point = at(theta)
		return Math.hypot(point.x - center.x, point.y - center.y) - center.r
	}
	const candidates: Point[] = []
	let previousTheta = 0
	let previousValue = f(0)
	for (let i = 1; i <= 720; i++) {
		const theta = (i / 720) * Math.PI * 2
		const value = f(theta)
		if (Math.abs(value) < 1e-6) {
			candidates.push(at(theta))
		} else if (previousValue * value < 0) {
			let low = previousTheta
			let high = theta
			let lowValue = previousValue
			for (let step = 0; step < 40; step++) {
				const mid = (low + high) / 2
				const midValue = f(mid)
				if (lowValue * midValue <= 0) {
					high = mid
				} else {
					low = mid
					lowValue = midValue
				}
			}
			candidates.push(at((low + high) / 2))
		}
		previousTheta = theta
		previousValue = value
	}
	if (candidates.length === 0) return null
	candidates.sort((a, b) => Math.hypot(a.x - toward.x, a.y - toward.y) - Math.hypot(b.x - toward.x, b.y - toward.y))
	return candidates[0] ?? null
}
