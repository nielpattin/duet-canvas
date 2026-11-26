import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	ARROW_HEAD_LENGTH,
	ARROW_TERMINAL_GAP,
	arrowheadPath,
	terminalPoint,
} from '../../src/engine/geometry/arrow.ts'

test('an arrowhead pulls the terminal short of the bound edge', () => {
	assert.deepEqual(
		terminalPoint({ x: 420, y: 165 }, { x: 320, y: 165 }, true),
		{ x: 420 - ARROW_TERMINAL_GAP, y: 165 }
	)
	assert.deepEqual(terminalPoint({ x: 420, y: 165 }, { x: 320, y: 165 }, false), {
		x: 420,
		y: 165,
	})
})

test('the arrowhead is an open chevron behind the tip', () => {
	const path = arrowheadPath({ x: 406.5, y: 165 }, { x: 320, y: 165 })
	const coords = (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
	assert.equal(coords.length, 6)
	assert.ok(Math.abs(coords[0]! - 397.4067) < 0.01)
	assert.ok(Math.abs(coords[1]! - 159.75) < 0.01)
	assert.equal(coords[2], 406.5)
	assert.equal(coords[3], 165)
	assert.ok(Math.abs(coords[4]! - 397.4067) < 0.01)
	assert.ok(Math.abs(coords[5]! - 170.25) < 0.01)
	assert.ok(ARROW_HEAD_LENGTH > 0)
})
