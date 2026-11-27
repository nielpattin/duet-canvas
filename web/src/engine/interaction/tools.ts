import { b64Vecs, createShapeId, type TLShape } from '@tldraw/tlschema'
import type { IndexKey } from '@tldraw/utils'
import type { Point } from '../model/geometry.ts'

const base = (pageId: string, index: IndexKey) => ({
	id: createShapeId(),
	typeName: 'shape',
	x: 0,
	y: 0,
	rotation: 0,
	index,
	parentId: pageId,
	isLocked: false,
	opacity: 1,
	meta: {},
})

export function createDrawShape(points: Point[], pageId: string, index: IndexKey, highlight = false): TLShape {
	const encoded = highlight ? b64Vecs.encodePoints2D(points.map((point) => ({ ...point, z: 0.5 }))) : b64Vecs.encodePoints(points.map((point) => ({ ...point, z: 0.5 })))
	return {
		...base(pageId, index),
		type: highlight ? 'highlight' : 'draw',
		props: highlight
			? { color: 'yellow', size: 'm', segments: [{ type: 'free', path: encoded, dim: 2 }], isComplete: true, isPen: false, scale: 1, scaleX: 1, scaleY: 1 }
			: { color: 'black', fill: 'none', dash: 'draw', size: 'm', segments: [{ type: 'free', path: encoded }], isComplete: true, isClosed: false, isPen: false, scale: 1, scaleX: 1, scaleY: 1 },
	} as unknown as TLShape
}

export function updateFreehand(shape: TLShape, points: Point[], highlight = false): TLShape {
	const encoded = highlight ? b64Vecs.encodePoints2D(points.map((point) => ({ ...point, z: 0.5 }))) : b64Vecs.encodePoints(points.map((point) => ({ ...point, z: 0.5 })))
	const props = shape.props as Record<string, unknown>
	return {
		...shape,
		props: {
			...props,
			segments: [{ ...(props.segments as Array<Record<string, unknown>>)[0], path: encoded }],
		},
	} as TLShape
}

export function createLineShape(start: Point, end: Point, pageId: string, index: IndexKey): TLShape {
	return {
		...base(pageId, index),
		type: 'line',
		props: {
			color: 'black',
			dash: 'draw',
			size: 'm',
			spline: 'line',
			points: {
				start: { id: 'start', index: 'a1', ...start },
				end: { id: 'end', index: 'a2', ...end },
			},
			scale: 1,
		},
	} as unknown as TLShape
}

export function updateLine(shape: TLShape, end: Point): TLShape {
	const props = shape.props as { points: Record<string, { id: string; index: string; x: number; y: number }> }
	const points = { ...props.points }
	points.end = { ...points.end!, x: end.x, y: end.y }
	return { ...shape, props: { ...props, points } } as TLShape
}

export function createFrameShape(point: Point, pageId: string, index: IndexKey): TLShape {
	return {
		...base(pageId, index),
		type: 'frame',
		x: point.x,
		y: point.y,
		props: { w: 1, h: 1, name: 'Frame', color: 'black' },
	} as unknown as TLShape
}
