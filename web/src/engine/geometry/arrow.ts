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
