import { Fragment } from 'react'
import { useValue } from '@tldraw/state-react'
import type { TLAsset, TLShape, TLBinding } from '@tldraw/tlschema'
import type { CanvasEditor } from '../editor.ts'
import { boxIntersects, expandBox } from '../model/geometry.ts'
import { getShapeUtil, shapeBounds, type RenderContext } from './shapeUtils.tsx'
import './engine.css'

const isShape = (record: { typeName: string }): record is TLShape => record.typeName === 'shape'
const isBinding = (record: { typeName: string }): record is TLBinding => record.typeName === 'binding'
const isAsset = (record: { typeName: string }): record is TLAsset => record.typeName === 'asset'

function pageOf(shape: TLShape, byId: Map<string, TLShape>): string | null {
	let parent: string = shape.parentId
	for (let depth = 0; depth < 50; depth++) {
		if (parent.startsWith('page:')) return parent
		const next = byId.get(parent)
		if (!next) return null
		parent = next.parentId
	}
	return null
}

export function EngineCanvas({
	editor,
	width,
	height,
}: {
	editor: CanvasEditor
	width: number
	height: number
}) {
	const pageId = useValue(editor.currentPageId)
	const camera = useValue(editor.camera)
	const records = useValue('canvas-records', () => editor.store.allRecords(), [editor.store, editor])
	const shapes = records.filter(isShape)
	const byId = new Map(shapes.map((shape) => [shape.id, shape]))
	const bindings = records.filter(isBinding)
	const assets = new Map(records.filter(isAsset).map((asset) => [asset.id, asset]))
	const pageShapes = shapes.filter((shape) => pageOf(shape, byId) === pageId)
	const children = new Map<string, TLShape[]>()
	for (const shape of pageShapes) {
		const list = children.get(shape.parentId) ?? []
		list.push(shape)
		children.set(shape.parentId, list)
	}
	for (const list of children.values()) list.sort((a, b) => (a.index < b.index ? -1 : 1))

	const ordered: TLShape[] = []
	const visit = (shape: TLShape) => {
		ordered.push(shape)
		for (const child of children.get(shape.id) ?? []) visit(child)
	}
	for (const shape of children.get(pageId) ?? []) visit(shape)

	const ctx: RenderContext = { byId, bindings, assets }
	const view = { x: camera.x, y: camera.y, w: width / camera.z, h: height / camera.z }
	const margin = 200 / camera.z
	const visible = ordered.filter((shape) => {
		if (!getShapeUtil(shape)) return false
		return boxIntersects(expandBox(shapeBounds(shape, ctx), margin), view)
	})

	const transform = `translate(${-camera.x * camera.z}px, ${-camera.y * camera.z}px) scale(${camera.z})`
	return (
		<div
			className="engine-canvas"
			style={{
				width,
				height,
				backgroundSize: `${10 * camera.z}px ${10 * camera.z}px`,
				backgroundPosition: `${-camera.x * camera.z - 2}px ${-camera.y * camera.z - 2}px`,
			}}
		>
			<svg className="engine-svg" width={width} height={height}>
				<g transform={`translate(${-camera.x * camera.z} ${-camera.y * camera.z}) scale(${camera.z})`}>
					{visible.map((shape) => {
						const util = getShapeUtil(shape)
						const svg = util?.renderSvg?.(shape, ctx)
						return svg ? <Fragment key={`svg:${shape.id}`}>{svg}</Fragment> : null
					})}
				</g>
			</svg>
			<div className="engine-overlay" style={{ transform, transformOrigin: '0 0' }}>
				{visible.map((shape) => {
					const util = getShapeUtil(shape)
					return <Fragment key={`html:${shape.id}`}>{util?.renderHtml?.(shape, ctx)}</Fragment>
				})}
			</div>
		</div>
	)
}
