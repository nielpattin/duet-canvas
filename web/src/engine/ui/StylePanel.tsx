import { useValue } from '@tldraw/state-react'
import type { CanvasEditor } from '../editor.ts'
import type { TLShape } from '@tldraw/tlschema'

const COLORS: Array<[string, string]> = [
	['black', '#1d1d1d'],
	['grey', '#868e96'],
	['violet', '#7048e8'],
	['blue', '#4465e9'],
	['green', '#099268'],
	['yellow', '#f5d90a'],
	['orange', '#e8590c'],
	['red', '#e03131'],
	['white', '#ffffff'],
]

export function StylePanel({ editor }: { editor: CanvasEditor }) {
	const selectedIds = useValue(editor.selection.selectedIds)
	const scheme = useValue(editor.colorScheme)
	const records = useValue('style-panel-records', () => editor.store.allRecords(), [editor.store, editor])
	const shapes = selectedIds
		.map((id) => records.find((record) => record.typeName === 'shape' && record.id === id) as TLShape | undefined)
		.filter(Boolean) as TLShape[]
	if (shapes.length === 0) return null
	const first = shapes[0]!
	const props = first.props as Record<string, unknown>
	const dark = scheme === 'dark' || (scheme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
	const apply = (key: string, value: string) => {
		editor.run(() => {
			editor.store.put(
				shapes
					.filter((shape) => !shape.isLocked && key in (shape.props as object))
					.map((shape) => ({ ...shape, props: { ...(shape.props as object), [key]: value } } as TLShape))
			)
		})
	}
	const has = (key: string) => key in (first.props as object)
	const button = (label: string, active: boolean, onClick: () => void, key: string, value: string) => (
		<button
			key={`${key}:${value}`}
			data-style={key}
			data-value={value}
			onClick={onClick}
			style={{
				border: active ? '2px solid #4263eb' : '1px solid #e5e7eb',
				background: active ? '#edf2ff' : '#ffffff',
				borderRadius: 5,
				padding: '3px 6px',
				font: '12px IBM Plex Sans, sans-serif',
				cursor: 'pointer',
			}}
		>
			{label}
		</button>
	)
	return (
		<div
			data-style-panel
			data-dark={dark}
			onPointerDown={(event) => event.stopPropagation()}
			onPointerUp={(event) => event.stopPropagation()}
			onContextMenu={(event) => event.stopPropagation()}
			style={{
				position: 'absolute',
				top: 56,
				right: 12,
				zIndex: 6,
				display: 'flex',
				flexWrap: 'wrap',
				alignItems: 'center',
				justifyContent: 'flex-start',
				gap: 6,
				width: 190,
				padding: '7px 9px',
				background: '#ffffff',
				border: '1px solid #e5e7eb',
				borderRadius: 10,
				boxShadow: '0 8px 24px rgba(15,23,31,0.12)',
				font: '12px IBM Plex Sans, sans-serif',
			}}
		>
			{COLORS.map(([name, color]) => (
				<button
					key={name}
					data-style-color={name}
					aria-label={name}
					onClick={() => apply('color', name)}
					style={{
						width: 18,
						height: 18,
						borderRadius: '50%',
						border: props.color === name ? '2px solid #4263eb' : '1px solid #ced4da',
						background: color,
						cursor: 'pointer',
						padding: 0,
					}}
				/>
			))}
			{has('fill') && (
				<span style={{ display: 'flex', gap: 3, marginLeft: 4 }}>
					{['none', 'semi', 'solid'].map((value) => button(value, props.fill === value, () => apply('fill', value), 'fill', value))}
				</span>
			)}
			{has('dash') && (
				<span style={{ display: 'flex', gap: 3 }}>
					{['draw', 'solid', 'dashed'].map((value) => button(value, props.dash === value, () => apply('dash', value), 'dash', value))}
				</span>
			)}
			{has('size') && <span style={{ display: 'flex', gap: 3 }}>{['s', 'm', 'l'].map((value) => button(value, props.size === value, () => apply('size', value), 'size', value))}</span>}
		</div>
	)
}
