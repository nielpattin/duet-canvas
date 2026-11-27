import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	circleArc,
	circleEllipseIntersection,
	circleRectIntersections,
	circleThrough,
} from '../../src/engine/geometry/arrow.ts'

const a = { x: 200, y: 165 }
const b = { x: 540, y: 165 }
const middle = { x: 370, y: 233 }
const circle = circleThrough(a, b, middle)!

test('the reference curve is a circle through the centres and the bend point', () => {
	assert.ok(circle)
	assert.ok(Math.abs(circle.x - 370) < 1e-9)
	assert.ok(Math.abs(circle.y + 13.5) < 1e-9)
	assert.ok(Math.abs(circle.r - 246.5) < 1e-9)
})

test('the rectangle and ellipse meet the reference arc', () => {
	const start = circleRectIntersections(circle, { x: 80, y: 90, w: 240, h: 150 }).sort(
		(p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y)
	)[0]!
	assert.ok(Math.abs(start.x - 320) < 1e-6)
	assert.ok(Math.abs(start.y - 227.8757) < 1e-3)
	const end = circleEllipseIntersection(circle, { x: 420, y: 90, w: 240, h: 150 }, a)!
	assert.ok(Math.abs(end.x - 454.94) < 0.1)
	assert.ok(Math.abs(end.y - 217.9) < 0.1)
	const arc = circleArc(circle, start, end, middle, 40)
	assert.ok(Math.hypot(arc[0]!.x - start.x, arc[0]!.y - start.y) < 1e-6)
	assert.ok(Math.hypot(arc.at(-1)!.x - end.x, arc.at(-1)!.y - end.y) < 1e-6)
})
