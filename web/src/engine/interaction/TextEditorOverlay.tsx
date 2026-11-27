import { useRef } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Underline from '@tiptap/extension-underline'
import type { TLShape } from '@tldraw/tlschema'
import type { CanvasEditor } from '../editor.ts'
import { absolutePosition } from '../render/shapeUtils.tsx'

const SIZE = { s: 16, m: 18, l: 22 } as const
const NOTE_COLORS: Record<string, string> = {
	yellow: '#fed49a',
	orange: '#ffc078',
	green: '#b2f2bb',
	blue: '#a5d8ff',
	red: '#ffc9c9',
	'light-red': '#ffc9c9',
	'light-violet': '#e5dbff',
	'light-blue': '#d0ebff',
	'light-green': '#d3f9d8',
	violet: '#d0bfff',
	grey: '#dee2e6',
	white: '#ffffff',
}

export function CaptionEditorOverlay({
	shape,
	editor,
	camera,
	onDone,
}: {
	shape: TLShape
	editor: CanvasEditor
	camera: { x: number; y: number; z: number }
	onDone: () => void
}) {
	const saved = useRef(false)
	const byId = new Map<string, TLShape>()
	for (const record of editor.store.allRecords()) {
		if (record.typeName === 'shape') byId.set(record.id, record as TLShape)
	}
	const position = absolutePosition(shape, byId)
	const props = shape.props as Record<string, unknown>
	const width = Number(props.w ?? 0)
	const height = Number(props.h ?? 0)
	const save = (value: string) => {
		if (saved.current) return
		saved.current = true
		const current = editor.store.get(shape.id) as TLShape | undefined
		if (current && String((current.props as Record<string, unknown>).caption ?? '') !== value) {
			editor.run(() => {
				editor.store.put([{ ...current, props: { ...(current.props as object), caption: value } } as TLShape])
			})
		}
		onDone()
	}
	return (
		<input
			data-caption-editor={shape.id}
			autoFocus
			defaultValue={String(props.caption ?? '')}
			onPointerDown={(event) => event.stopPropagation()}
			onPointerUp={(event) => event.stopPropagation()}
			onDoubleClick={(event) => event.stopPropagation()}
			onBlur={(event) => save(event.currentTarget.value)}
			onKeyDown={(event) => {
				if (event.key === 'Escape') {
					event.preventDefault()
					event.stopPropagation()
					save(event.currentTarget.value)
				}
			}}
			style={{
				position: 'absolute',
				left: (position.x - camera.x) * camera.z,
				top: (position.y + height - camera.y) * camera.z,
				width: width * camera.z,
				height: 26 * camera.z,
				boxSizing: 'border-box',
				border: 'none',
				outline: 'none',
				background: '#f9fafb',
				padding: `0 ${6 * camera.z}px`,
				font: `${15 * camera.z}px 'IBM Plex Sans', sans-serif`,
				color: '#1d1d1d',
				transform: `rotate(${position.rotation}rad)`,
				transformOrigin: '0 0',
				zIndex: 3,
			}}
		/>
	)
}

export function TextEditorOverlay({
	shape,
	editor,
	camera,
	onDone,
}: {
	shape: TLShape
	editor: CanvasEditor
	camera: { x: number; y: number; z: number }
	onDone: () => void
}) {
	const saved = useRef(false)
	const props = shape.props as Record<string, unknown>
	const note = shape.type === 'note'
	const width = note ? 200 : Number(props.w ?? 328)
	const fontSize = note ? 22 : (SIZE[(props.size as keyof typeof SIZE) ?? 'm'] ?? SIZE.m)
	const lineHeight = note ? 30 : Math.round(fontSize * (4 / 3))
	const byId = new Map<string, TLShape>()
	for (const record of editor.store.allRecords()) {
		if (record.typeName === 'shape') byId.set(record.id, record as TLShape)
	}
	const position = absolutePosition(shape, byId)

	const tiptap = useEditor({
		extensions: [StarterKit, Underline, Link.configure({ openOnClick: false })],
		content: props.richText as object,
		autofocus: 'end',
		onBlur: () => save(),
	})

	const save = () => {
		if (saved.current) return
		saved.current = true
		const content = tiptap?.getJSON()
		if (!content) {
			onDone()
			return
		}
		const current = editor.store.get(shape.id) as TLShape | undefined
		if (current) {
			const meta = current.meta as { kind?: string; status?: string; answeredBy?: string }
			const nextMeta = meta.kind === 'mark' && meta.status === 'answered' ? { ...meta, status: 'open', answeredBy: undefined } : meta
			editor.run(() => {
				editor.store.put([{ ...current, meta: nextMeta, props: { ...(current.props as object), richText: content } } as TLShape])
			})
		}
		onDone()
	}

	const left = (position.x - camera.x) * camera.z
	const top = (position.y - camera.y) * camera.z
	return (
		<div
			data-editor-overlay={shape.id}
			onPointerDown={(event) => event.stopPropagation()}
			onPointerUp={(event) => event.stopPropagation()}
			onDoubleClick={(event) => event.stopPropagation()}
			style={{
				position: 'absolute',
				left,
				top,
				width: width * camera.z,
				height: note ? 200 * camera.z : undefined,
				padding: 16 * camera.z,
				boxSizing: 'border-box',
				background: note ? NOTE_COLORS[String(props.color ?? 'yellow')] : 'transparent',
				boxShadow: note ? '0 4.49px 5px -5px rgba(15,23,31,0.6), 0 7.55px 9.55px -7.04px rgba(15,23,31,0.35)' : 'none',
				fontFamily: note || props.font === 'draw' ? "'Shantell Sans', cursive" : "'IBM Plex Sans', sans-serif",
				fontWeight: note || props.font === 'draw' ? 500 : 400,
				fontSize: fontSize * camera.z,
				lineHeight: `${lineHeight * camera.z}px`,
				textAlign: note ? 'center' : (String(props.textAlign ?? 'start') as 'start' | 'center' | 'end'),
				color: '#1d1d1d',
				transform: `rotate(${position.rotation}rad)`,
				transformOrigin: 'center',
				zIndex: 3,
			}}
			onKeyDown={(event) => {
				if (event.key === 'Escape') {
					event.preventDefault()
					event.stopPropagation()
					save()
				}
			}}
		>
			<style>{`.engine-interaction .ProseMirror { outline: none; min-height: 1em; white-space: pre-wrap; }`}</style>
			<EditorContent editor={tiptap} />
		</div>
	)
}
