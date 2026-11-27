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
import { getSelectionHandle, selectedShapes, selectionBounds } from './selection.ts'
import { resizeBox, resizeShapes, rotateShapes, snapOffset, type ResizeHandle } from './transform.ts'
import { CaptionEditorOverlay, TextEditorOverlay } from './TextEditorOverlay.tsx'
import { cloneShapes } from './clipboard.ts'
import { sceneContext } from '../render/scene.ts'
import { shapeBounds } from '../render/shapeUtils.tsx'

type Drag =
	| { mode: 'pan'; startX: number; startY: number; camera: Camera }
	| { mode: 'marquee'; start: Point; additive: boolean }
	| {
			mode: 'move'
			start: Point
			ids: string[]
			originals: Map<string, TLShape>
			before: Map<string, TLShape>
			startBox: Box
			others: Box[]
			moved: boolean
	  }
	| {
			mode: 'resize'
			handle: ResizeHandle
			startBox: Box
			originals: Array<{ shape: TLShape; bounds: Box }>
			before: Map<string, TLShape>
	  }
	| { mode: 'rotate'; center: Point; startAngle: number; originals: TLShape[]; before: Map<string, TLShape> }

function normalizedBox(a: Point, b: Point): Box {
	return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
}

export function InteractiveCanvas({ editor, width, height }: { editor: CanvasEditor; width: number; height: number }) {
	const container = useRef<HTMLDivElement | null>(null)
	const drag = useRef<Drag | null>(null)
	const [marquee, setMarquee] = useState<Box | null>(null)
	const [editingId, setEditingId] = useState<string | null>(null)
	const [contextMenu, setContextMenu] = useState<{ x: number; y: number; shapeId: string | null } | null>(null)
	const clipboard = useRef<TLShape[]>([])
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

	const onDoubleClick = (event: React.MouseEvent) => {
		if (event.button !== 0) return
		const hit = hitTest(scene, pagePoint(event), 8 / camera.z)
		if (hit && (hit.type === 'text' || hit.type === 'note' || hit.type === 'media-card')) {
			editor.selection.select([hit.id])
			setEditingId(hit.id)
		}
	}

	const capture = (event: React.PointerEvent) => {
		container.current?.setPointerCapture(event.pointerId)
	}

	const release = (event: React.PointerEvent) => {
		container.current?.releasePointerCapture(event.pointerId)
	}

	const recordTransform = (before: Map<string, TLShape>) => {
		const updated: Record<string, [TLShape, TLShape]> = {}
		for (const [id, previous] of before) {
			const after = editor.store.get(id as TLShape['id']) as TLShape | undefined
			if (after && JSON.stringify(after) !== JSON.stringify(previous)) {
				updated[id] = [previous, after]
			}
		}
		if (Object.keys(updated).length > 0) editor.history.record({ added: {}, updated, removed: {} })
	}

	const selected = () =>
		(editor.selection.selectedIds.get()
			.map((id) => scene.byId.get(id))
			.filter(Boolean) as TLShape[])

	const copy = () => {
		clipboard.current = selected().map((shape) => structuredClone(shape))
	}

	const deleteSelection = () => {
		const ids = editor.selection.selectedIds.get()
		if (ids.length === 0) return
		editor.run(() => editor.store.remove(ids as TLShape['id'][]))
		editor.selection.clear()
	}

	const paste = (offset = 20) => {
		if (clipboard.current.length === 0) return
		const clones = cloneShapes(clipboard.current, offset)
		editor.run(() => editor.store.put(clones))
		editor.selection.select(clones.map((shape) => shape.id))
	}

	const duplicate = () => {
		const shapes = selected()
		if (shapes.length === 0) return
		const clones = cloneShapes(shapes)
		editor.run(() => editor.store.put(clones))
		editor.selection.select(clones.map((shape) => shape.id))
	}

	const onPointerDown = (event: React.PointerEvent) => {
		setContextMenu(null)
		if (event.button !== 0 && event.button !== 1) return
		event.preventDefault()
		if (event.button === 1 || tool === 'hand') {
			drag.current = { mode: 'pan', startX: event.clientX, startY: event.clientY, camera }
			editor.setCursor('grabbing')
			capture(event)
			return
		}
		const point = pagePoint(event)
		const selectedIds = editor.selection.selectedIds.get()
		const box = selectionBounds(scene, selectedIds)
		const handle = box ? getSelectionHandle(box, point, camera.z) : null
		if (box && handle) {
			const ctx = sceneContext(scene)
			const before = new Map<string, TLShape>()
			for (const shape of selectedShapes(scene, selectedIds)) before.set(shape.id, shape)
			if (handle === 'rotate') {
				const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
				drag.current = {
					mode: 'rotate',
					center,
					startAngle: Math.atan2(point.y - center.y, point.x - center.x),
					originals: [...before.values()],
					before,
				}
			} else {
				drag.current = {
					mode: 'resize',
					handle,
					startBox: box,
					originals: [...before.values()].map((shape) => ({ shape, bounds: shapeBounds(shape, ctx) })),
					before,
				}
			}
			capture(event)
			return
		}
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
				const ctx = sceneContext(scene)
				const startBox = selectionBounds(scene, next) ?? { x: point.x, y: point.y, w: 0, h: 0 }
				const others: Box[] = []
				for (const shape of scene.ordered) {
					if (next.includes(shape.id)) continue
					others.push(shapeBounds(shape, ctx))
				}
				drag.current = { mode: 'move', start: point, ids: next, originals, before: new Map(originals), startBox, others, moved: false }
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
			const rawDx = point.x - current.start.x
			const rawDy = point.y - current.start.y
			if (!current.moved && Math.hypot(rawDx, rawDy) < 3) return
			current.moved = true
			const snapped = snapOffset(current.startBox, current.others, rawDx, rawDy, 6 / camera.z)
			const next: TLShape[] = []
			for (const original of current.originals.values()) {
				next.push({ ...original, x: original.x + snapped.dx, y: original.y + snapped.dy })
			}
			editor.store.put(next)
			return
		}
		if (current.mode === 'resize') {
			const nextBox = resizeBox(current.startBox, current.handle, pagePoint(event))
			editor.store.put(resizeShapes(current.originals, current.startBox, nextBox))
			return
		}
		if (current.mode === 'rotate') {
			const point = pagePoint(event)
			const angle = Math.atan2(point.y - current.center.y, point.x - current.center.x)
			editor.store.put(rotateShapes(current.originals, angle - current.startAngle))
			return
		}
		setMarquee(normalizedBox(current.start, pagePoint(event)))
	}

	const onPointerUp = (event: React.PointerEvent) => {
		const current = drag.current
		drag.current = null
		if (current?.mode === 'move') {
			if (current.moved) recordTransform(current.before)
			release(event)
			return
		}
		if (current?.mode === 'resize' || current?.mode === 'rotate') {
			recordTransform(current.before)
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

	const onContextMenu = (event: React.MouseEvent) => {
		event.preventDefault()
		const hit = hitTest(scene, pagePoint(event), 8 / camera.z)
		if (hit && !editor.selection.selectedIds.get().includes(hit.id)) editor.selection.select([hit.id])
		setContextMenu({ x: event.clientX, y: event.clientY, shapeId: hit?.id ?? null })
		setEditingId(null)
	}

	useMountEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null
			if (target?.closest('input, textarea, [contenteditable="true"]')) return
			if (!event.ctrlKey && !event.metaKey && event.key === 'v') {
				editor.setCurrentTool('select')
				editor.setCursor('default')
			} else if (!event.ctrlKey && !event.metaKey && event.key === 'h') {
				editor.setCurrentTool('hand')
				editor.setCursor('grab')
			} else if (event.key === 'Escape') {
				editor.selection.clear()
				setMarquee(null)
				setContextMenu(null)
			} else if (!event.ctrlKey && !event.metaKey && event.key === '0') {
				editor.camera.set({ x: 0, y: 0, z: 1 })
			} else if (!event.ctrlKey && !event.metaKey && (event.key === '=' || event.key === '+')) {
				const current = editor.camera.get()
				editor.camera.set(zoomAtViewportPoint(current, { x: width / 2, y: height / 2 }, current.z * 1.2))
			} else if (!event.ctrlKey && !event.metaKey && event.key === '-') {
				const current = editor.camera.get()
				editor.camera.set(zoomAtViewportPoint(current, { x: width / 2, y: height / 2 }, current.z / 1.2))
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
				event.preventDefault()
				if (event.shiftKey) editor.redo()
				else editor.undo()
			} else if (event.key === 'Delete' || event.key === 'Backspace') {
				deleteSelection()
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
				event.preventDefault()
				copy()
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'x') {
				event.preventDefault()
				copy()
				deleteSelection()
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
				event.preventDefault()
				paste()
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
				event.preventDefault()
				duplicate()
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
				event.preventDefault()
				editor.selection.select(scene.ordered.filter((shape) => !shape.isLocked).map((shape) => shape.id))
			} else if (event.key.startsWith('Arrow')) {
				const ids = editor.selection.selectedIds.get()
				if (ids.length === 0) return
				event.preventDefault()
				const step = event.shiftKey ? 10 : 1
				const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
				const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
				editor.run(() => {
					for (const id of ids) {
						const shape = editor.store.get(id as TLShape['id']) as TLShape | undefined
						if (shape) editor.store.put([{ ...shape, x: shape.x + dx, y: shape.y + dy }])
					}
				})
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
			onDoubleClick={onDoubleClick}
			onContextMenu={onContextMenu}
		>
			<EngineCanvas editor={editor} width={width} height={height} marquee={marquee} editingId={editingId} />
			{editingId && scene.byId.get(editingId)?.type === 'media-card' && (
				<CaptionEditorOverlay
					shape={scene.byId.get(editingId)!}
					editor={editor}
					camera={camera}
					onDone={() => setEditingId(null)}
				/>
			)}
			{editingId && scene.byId.get(editingId) && scene.byId.get(editingId)!.type !== 'media-card' && (
				<TextEditorOverlay
					shape={scene.byId.get(editingId)!}
					editor={editor}
					camera={camera}
					onDone={() => setEditingId(null)}
				/>
			)}
			{contextMenu && (
				<div
					data-context-menu
					onPointerDown={(event) => event.stopPropagation()}
					onContextMenu={(event) => event.preventDefault()}
					style={{
						position: 'fixed',
						left: contextMenu.x,
						top: contextMenu.y,
						zIndex: 10,
						background: '#ffffff',
						border: '1px solid #e5e7eb',
						borderRadius: 8,
						boxShadow: '0 8px 24px rgba(15,23,31,0.12)',
						padding: 4,
						minWidth: 150,
						font: '13px IBM Plex Sans, sans-serif',
					}}
				>
					{(contextMenu.shapeId
						? [
							['Duplicate', () => duplicate()],
							['Copy', () => copy()],
							['Cut', () => { copy(); deleteSelection() }],
							['Delete', () => deleteSelection()],
						]
						: [['Paste', () => paste()]]
					).map(([label, action]) => (
						<button
							key={label as string}
							onClick={() => { (action as () => void)(); setContextMenu(null) }}
							style={{ display: 'block', width: '100%', border: 'none', background: 'transparent', textAlign: 'left', padding: '6px 8px', borderRadius: 4, cursor: 'pointer', font: 'inherit' }}
						>
							{label as string}
						</button>
					))}
				</div>
			)}
		</div>
	)
}
