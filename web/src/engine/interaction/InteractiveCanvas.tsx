import { useRef, useState } from 'react'
import { useValue } from '@tldraw/state-react'
import type { CanvasEditor } from '../editor.ts'
import { panByViewport, viewportToPage, zoomAtViewportPoint, type Camera } from '../model/camera.ts'
import type { Box, Point } from '../model/geometry.ts'
import type { TLShape } from '@tldraw/tlschema'
import { EngineCanvas } from '../render/EngineCanvas.tsx'
import { buildScene } from '../render/scene.ts'
import { useMountEffect } from '../react/useMountEffect.ts'
import { boundsIntersectBox, hitTest } from './hitTest.ts'

type Drag =
	| { mode: 'pan'; startX: number; startY: number; camera: Camera }
	| { mode: 'marquee'; start: Point; additive: boolean }
	| { mode: 'move'; start: Point; ids: string[]; originals: Map<string, TLShape>; moved: boolean }

function normalizedBox(a: Point, b: Point): Box {
	return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
}

export function InteractiveCanvas({ editor, width, height }: { editor: CanvasEditor; width: number; height: number }) {
	const container = useRef<HTMLDivElement | null>(null)
	const drag = useRef<Drag | null>(null)
	const [marquee, setMarquee] = useState<Box | null>(null)
	const camera = useValue(editor.camera)
	const pageId = useValue(editor.currentPageId)
	const tool = useValue(editor.currentToolId)
	const cursor = useValue(editor.cursor)
	const records = useValue('interactive-records', () => editor.store.allRecords(), [editor.store, editor])
	const scene = buildScene(records, pageId)

	const viewportPoint = (event: { clientX: number; clientY: number }): Point => {
		const rect = container.current?.getBoundingClientRect()
		return {
			x: event.clientX - (rect?.left ?? 0),
			y: event.clientY - (rect?.top ?? 0),
		}
	}

	const pagePoint = (event: { clientX: number; clientY: number }): Point =>
		viewportToPage(camera, viewportPoint(event))

	const capture = (event: React.PointerEvent) => {
		container.current?.setPointerCapture(event.pointerId)
	}

	const release = (event: React.PointerEvent) => {
		container.current?.releasePointerCapture(event.pointerId)
	}

	const onPointerDown = (event: React.PointerEvent) => {
		if (event.button !== 0 && event.button !== 1) return
		event.preventDefault()
		if (event.button === 1 || tool === 'hand') {
			drag.current = { mode: 'pan', startX: event.clientX, startY: event.clientY, camera }
			editor.setCursor('grabbing')
			capture(event)
			return
		}
		const point = pagePoint(event)
		const hit = hitTest(scene, point, 8 / camera.z)
		if (hit) {
			const current = editor.selection.selectedIds.get()
			const next = event.shiftKey
				? current.includes(hit.id)
					? current.filter((id) => id !== hit.id)
					: [...current, hit.id]
				: [hit.id]
			editor.selection.select(next)
			const originals = new Map<string, TLShape>()
			for (const id of next) {
				const shape = scene.byId.get(id)
				if (shape) originals.set(id, shape)
			}
			if (next.includes(hit.id)) {
				drag.current = { mode: 'move', start: point, ids: next, originals, moved: false }
				capture(event)
			}
			return
		}
		if (!event.shiftKey) editor.selection.clear()
		drag.current = { mode: 'marquee', start: point, additive: event.shiftKey }
		setMarquee({ x: point.x, y: point.y, w: 0, h: 0 })
		capture(event)
	}

	const onPointerMove = (event: React.PointerEvent) => {
		const current = drag.current
		if (!current) return
		if (current.mode === 'pan') {
			editor.camera.set(
				panByViewport(current.camera, {
					x: event.clientX - current.startX,
					y: event.clientY - current.startY,
				})
			)
			return
		}
		if (current.mode === 'move') {
			const point = pagePoint(event)
			const dx = point.x - current.start.x
			const dy = point.y - current.start.y
			if (!current.moved && Math.hypot(dx, dy) < 3) return
			current.moved = true
			const next: TLShape[] = []
			for (const original of current.originals.values()) {
				next.push({ ...original, x: original.x + dx, y: original.y + dy })
			}
			editor.store.put(next)
			return
		}
		setMarquee(normalizedBox(current.start, pagePoint(event)))
	}

	const onPointerUp = (event: React.PointerEvent) => {
		const current = drag.current
		drag.current = null
		if (current?.mode === 'move') {
			if (current.moved) {
				const updated: Record<string, [TLShape, TLShape]> = {}
				for (const [id, before] of current.originals) {
					const after = editor.store.get(id as TLShape['id']) as TLShape | undefined
					if (after && (after.x !== before.x || after.y !== before.y)) {
						updated[id] = [before, after]
					}
				}
				if (Object.keys(updated).length > 0) {
					editor.history.record({ added: {}, updated, removed: {} })
				}
			}
			release(event)
			return
		}
		if (current?.mode === 'pan') {
			editor.setCursor(tool === 'hand' ? 'grab' : 'default')
			release(event)
			return
		}
		if (current?.mode === 'marquee') {
			const box = normalizedBox(current.start, pagePoint(event))
			const hits = boundsIntersectBox(scene, box)
				.map((shape) => shape.id)
				.filter((id) => !editor.selection.selectedIds.get().includes(id) || current.additive)
			const selected = current.additive
				? [...editor.selection.selectedIds.get(), ...hits]
				: hits
			editor.selection.select(selected)
			setMarquee(null)
			release(event)
		}
	}

	const onPointerCancel = () => {
		drag.current = null
		setMarquee(null)
	}

	const onWheel = (event: React.WheelEvent) => {
		event.preventDefault()
		if (event.ctrlKey || event.metaKey) {
			const anchor = viewportPoint(event)
			const factor = Math.exp(-event.deltaY * 0.0015)
			editor.camera.set(zoomAtViewportPoint(camera, anchor, camera.z * factor))
		} else {
			editor.camera.set(panByViewport(camera, { x: -event.deltaX, y: -event.deltaY }))
		}
	}

	useMountEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null
			if (target?.closest('input, textarea, [contenteditable="true"]')) return
			if (event.key === 'v') {
				editor.setCurrentTool('select')
				editor.setCursor('default')
			} else if (event.key === 'h') {
				editor.setCurrentTool('hand')
				editor.setCursor('grab')
			} else if (event.key === 'Escape') {
				editor.selection.clear()
				setMarquee(null)
			} else if (event.key === '0') {
				editor.camera.set({ x: 0, y: 0, z: 1 })
			} else if (event.key === '=' || event.key === '+') {
				const current = editor.camera.get()
				editor.camera.set(zoomAtViewportPoint(current, { x: width / 2, y: height / 2 }, current.z * 1.2))
			} else if (event.key === '-') {
				const current = editor.camera.get()
				editor.camera.set(zoomAtViewportPoint(current, { x: width / 2, y: height / 2 }, current.z / 1.2))
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
				event.preventDefault()
				if (event.shiftKey) editor.redo()
				else editor.undo()
			} else if (event.key === 'Delete' || event.key === 'Backspace') {
				const ids = editor.selection.selectedIds.get()
				if (ids.length > 0) {
					editor.run(() => editor.store.remove(ids as TLShape['id'][]))
					editor.selection.clear()
				}
			}
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	})

	const cursorStyle = typeof cursor === 'string' ? cursor : 'default'
	return (
		<div
			ref={container}
			className="engine-interaction"
			style={{ position: 'absolute', inset: 0, cursor: cursorStyle, touchAction: 'none' }}
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={onPointerUp}
			onPointerCancel={onPointerCancel}
			onWheel={onWheel}
		>
			<EngineCanvas editor={editor} width={width} height={height} marquee={marquee} />
		</div>
	)
}
