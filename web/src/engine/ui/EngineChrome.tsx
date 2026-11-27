import { useRef, useState } from 'react'
import { useValue } from '@tldraw/state-react'
import type { TLShape } from '@tldraw/tlschema'
import type { CanvasEditor } from '../editor.ts'
import { zoomAtViewportPoint } from '../model/camera.ts'
import { createPage, sortedPages } from '../model/page.ts'
import { cloneShapes } from '../interaction/clipboard.ts'
import { ChatToggle } from '../../chat/ChatPanel.tsx'
import { setDarkMode } from '../../chat/theme.ts'

const TOOLS: Array<[string, string, string]> = [
	['select', 'Select', 'M5 3l11 7-5 1-2 5z'],
	['hand', 'Hand', 'M6 9V6a1.5 1.5 0 013 0v2m0-3a1.5 1.5 0 013 0v3m0-2a1.5 1.5 0 013 0v3m0-1a1.5 1.5 0 013 0v4a5 5 0 01-5 5h-2a5 5 0 01-5-5v-2l-2-3a1.5 1.5 0 012-2l1 2z'],
	['draw', 'Draw', 'M4 17l1-4L14 4l3 3-9 9z M12 6l3 3'],
	['eraser', 'Eraser', 'M5 13l6-6 5 5-6 6H7z M4 18h14'],
	['arrow', 'Arrow', 'M4 16L16 4 M9 4h7v7'],
	['text', 'Text', 'M4 4h12M10 4v12M7 16h6'],
	['note', 'Note', 'M5 4h8l3 3v9H5z M13 4v3h3'],
	['image', 'Image', 'M4 5h12v10H4z M4 12l3-3 3 3 2-2 4 5 M13 8a1 1 0 100-2 1 1 0 000 2'],
]

const MORE_TOOLS: Array<[string, string, string]> = [
	['line', 'Line', 'M4 16L16 4'],
	['highlight', 'Highlight', 'M4 17l2-2 8-8 2 2-8 8z M12 5l2 2'],
	['frame', 'Frame', 'M4 6h12v10H4z M7 6V4h7v2'],
	['laser', 'Laser', 'M4 16c3-6 7-9 12-9 M15 5l2 2-2 2'],
	['geo:rectangle', 'Rectangle', 'M4 5h12v10H4z'],
	['geo:ellipse', 'Ellipse', 'M10 5c4 0 7 2.2 7 5s-3 5-7 5-7-2.2-7-5 3-5 7-5z'],
	['geo:diamond', 'Diamond', 'M10 4l6 6-6 6-6-6z'],
]

export function EngineChrome({ editor }: { editor: CanvasEditor }) {
	const tool = useValue(editor.currentToolId)
	const pageId = useValue(editor.currentPageId)
	const camera = useValue(editor.camera)
	const scheme = useValue(editor.colorScheme)
	const dark = scheme === 'dark' || (scheme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
	const locked = useValue(editor.isToolLocked)
	const selection = useValue(editor.selection.selectedIds)
	const records = useValue('chrome-records', () => editor.store.allRecords(), [editor.store, editor])
	const [menu, setMenu] = useState(false)
	const [help, setHelp] = useState(false)
	const [toolsMenu, setToolsMenu] = useState(false)
	const [toast, setToast] = useState<string | null>(null)
	const fileInput = useRef<HTMLInputElement | null>(null)
	const pages = sortedPages(editor.store)
	const shapes = records.filter((record): record is TLShape => record.typeName === 'shape')
	const openMarks = shapes.filter((shape) => (shape.meta as { kind?: string; status?: string }).kind === 'mark' && (shape.meta as { status?: string }).status === 'open')
	const markCount = openMarks.length
	const itemCount = shapes.length
	const setTool = (next: string) => {
		if (next === 'image') {
			fileInput.current?.click()
			return
		}
		editor.setCurrentTool(next)
		editor.setCursor(next === 'select' ? 'default' : next === 'hand' ? 'grab' : 'crosshair')
	}
	const deleteSelection = () => {
		const ids = editor.selection.selectedIds.get()
		if (!ids.length) return
		const bindingIds = records.filter((record) => record.typeName === 'binding' && (ids.includes(record.fromId) || ids.includes(record.toId))).map((record) => record.id)
		editor.run(() => editor.store.remove([...ids, ...bindingIds] as TLShape['id'][]))
		editor.selection.clear()
	}
	const duplicate = () => {
		const selected = idsShapes()
		if (!selected.length) return
		const clones = cloneShapes(selected)
		editor.run(() => editor.store.put(clones))
		editor.selection.select(clones.map((shape) => shape.id))
	}
	const idsShapes = () => shapes.filter((shape) => selection.includes(shape.id))
	const zoom = (factor: number) =>
		editor.camera.set(zoomAtViewportPoint(camera, { x: window.innerWidth / 2, y: window.innerHeight / 2 }, camera.z * factor))
	const exportJson = () => {
		const blob = new Blob([JSON.stringify(editor.store.allRecords(), null, 2)], { type: 'application/json' })
		const url = URL.createObjectURL(blob)
		const anchor = document.createElement('a')
		anchor.href = url
		anchor.download = 'canvas.json'
		anchor.click()
		URL.revokeObjectURL(url)
		setToast('Exported canvas.json')
		setMenu(false)
	}
	const newPage = () => {
		const page = createPage(editor.store, `Page ${pages.length + 1}`)
		editor.currentPageId.set(page.id)
		setMenu(false)
	}
	const setTheme = (next: 'light' | 'dark' | 'system') => {
		editor.colorScheme.set(next)
		setDarkMode(next === 'dark' || (next === 'system' && matchMedia('(prefers-color-scheme: dark)').matches))
		setMenu(false)
	}
	return (
		<>
			<div data-engine-topbar data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={chromeBar({ left: 12, top: 10 })}>
				<button onClick={() => setMenu((value) => !value)} title="Menu" aria-label="Menu" style={iconButton}>☰</button>
				<select
					value={pageId}
					onChange={(event) => editor.currentPageId.set(event.target.value as typeof pageId)}
					aria-label="Page"
					style={{ border: 'none', background: 'transparent', font: '13px IBM Plex Sans, sans-serif', cursor: 'pointer' }}
				>
					{pages.map((page) => <option key={page.id} value={page.id}>{page.name}</option>)}
				</select>
				<button onClick={() => editor.undo()} title="Undo" aria-label="Undo" style={iconButton}>↶</button>
				<button onClick={() => editor.redo()} title="Redo" aria-label="Redo" style={iconButton}>↷</button>
				<button onClick={deleteSelection} title="Delete" aria-label="Delete" style={iconButton}>
					<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11M9 9v5M11 9v5" /></svg>
				</button>
				<button onClick={duplicate} title="Duplicate" aria-label="Duplicate" style={iconButton}>
					<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="4" y="4" width="9" height="9" rx="1" /><path d="M7 7h9v9H7z" /></svg>
				</button>
			</div>
			<div data-engine-status data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8, alignItems: 'center', font: '12px IBM Plex Sans, sans-serif', zIndex: 7 }}>
				<span data-open-marks={markCount} onClick={() => { const mark = openMarks[0]; if (!mark) return; editor.selection.select([mark.id]); const box = { x: mark.x, y: mark.y, w: 200, h: 200 }; const current = editor.camera.get(); editor.camera.set({ ...current, x: box.x + box.w / 2 - window.innerWidth / 2, y: box.y + box.h / 2 - window.innerHeight / 2 }) }} style={{ ...pill, borderColor: markCount > 0 ? '#e0457b' : '#e5e7eb', color: markCount > 0 ? '#e0457b' : '#1d1d1d' }}>{itemCount} items · {markCount} open marks</span>
				<ChatToggle />
				<button onClick={() => setMenu((value) => !value)} title="More" aria-label="More" style={pill}>⋯</button>
			</div>
			<div data-engine-toolbar data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ position: 'absolute', left: '50%', bottom: 8, transform: 'translateX(-50%)', height: 48, boxSizing: 'border-box', display: 'flex', gap: 4, padding: 4, maxWidth: 'calc(100vw - 24px)', overflowX: 'auto', background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, boxShadow: '0 8px 24px rgba(15,23,31,0.12)', zIndex: 6 }}>
				{TOOLS.map(([id, label, path]) => (
					<button key={id} data-tool={id} title={label} aria-label={label} onClick={() => setTool(id)} style={{ ...toolButton, background: tool === id ? (dark ? '#173a5e' : '#e7f5ff') : 'transparent', color: tool === id ? (dark ? '#74c0fc' : '#1c7ed6') : (dark ? '#dee2e6' : '#495057') }}>
						<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
					</button>
				))}
				<button data-tool="more" title="More tools" aria-label="More tools" onClick={() => setToolsMenu((value) => !value)} style={{ ...toolButton, color: dark ? '#dee2e6' : '#495057' }}>⋯</button>
			</div>
			{toolsMenu && (
				<div data-tools-menu data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ ...chromeBar({ padding: '5px' }), left: '50%', top: 'auto', bottom: 58, transform: 'translateX(-50%)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, minWidth: 230 }}>
					{MORE_TOOLS.map(([id, label]) => (
						<button key={id} data-more-tool={id} onClick={() => { setTool(id); setToolsMenu(false) }} style={menuButton}>{label}</button>
					))}
				</div>
			)}
			<div data-engine-zoom data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ ...chromeBar({}), left: 12, bottom: 14, top: undefined }}>
				<button onClick={() => zoom(1 / 1.2)} title="Zoom out" aria-label="Zoom out" style={iconButton}>−</button>
				<button onClick={() => editor.camera.set({ x: 0, y: 0, z: 1 })} title="Reset zoom" style={{ ...iconButton, minWidth: 48 }}>{Math.round(camera.z * 100)}%</button>
				<button onClick={() => zoom(1.2)} title="Zoom in" aria-label="Zoom in" style={iconButton}>+</button>
			</div>
			{menu && (
				<div data-engine-menu data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ ...chromeBar({ padding: '5px' }), top: 48, left: 12, display: 'grid', gap: 2, minWidth: 190 }}>
					<button onClick={newPage} style={menuButton}>New page</button>
					<button onClick={() => setTheme('light')} style={menuButton}>Light theme {scheme === 'light' ? '✓' : ''}</button>
					<button onClick={() => setTheme('dark')} style={menuButton}>Dark theme {scheme === 'dark' ? '✓' : ''}</button>
					<button onClick={() => setTheme('system')} style={menuButton}>System theme {scheme === 'system' ? '✓' : ''}</button>
					<button onClick={() => { editor.isToolLocked.set(!locked); setMenu(false) }} style={menuButton}>Tool lock {locked ? '✓' : ''}</button>
					<button onClick={exportJson} style={menuButton}>Export JSON</button>
					<button onClick={() => { setHelp(true); setMenu(false) }} style={menuButton}>Keyboard shortcuts</button>
				</div>
			)}
			{help && (
				<div data-engine-help data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,31,0.25)', display: 'grid', placeItems: 'center', zIndex: 20 }} onClick={() => setHelp(false)}>
					<div onClick={(event) => event.stopPropagation()} style={{ ...chromeBar({}), position: 'relative', display: 'grid', gap: 8, width: 330, padding: 18 }}>
						<strong style={{ font: '600 15px IBM Plex Sans, sans-serif' }}>Keyboard shortcuts</strong>
						{[
							['V / H', 'Select / hand'],
							['D / L / G', 'Draw / line / highlight'],
							['A / F', 'Arrow / frame'],
							['E / K', 'Eraser / laser'],
							['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
							['Ctrl+C / Ctrl+V / Ctrl+D', 'Copy / paste / duplicate'],
							['Ctrl+M', 'Mark selection'],
						].map(([keys, label]) => <div key={keys} style={{ display: 'flex', justifyContent: 'space-between', gap: 20, font: '13px IBM Plex Sans, sans-serif' }}><span>{label}</span><code>{keys}</code></div>)}
						<button onClick={() => setHelp(false)} style={{ ...pill, justifySelf: 'end' }}>Close</button>
					</div>
				</div>
			)}
			{toast && <div data-engine-toast data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ position: 'absolute', bottom: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 9, ...pill, cursor: 'default' }}>{toast}</div>}
			<input
				ref={fileInput}
				type="file"
				accept="image/png,image/jpeg,image/gif,image/webp"
				style={{ display: 'none' }}
				onChange={(event) => {
					const file = event.currentTarget.files?.[0]
					if (file) window.dispatchEvent(new CustomEvent('duet-add-image', { detail: file }))
					event.currentTarget.value = ''
				}}
			/>
		</>
	)
}

function chromeBar({ left, top, padding = '4px 6px' }: { left?: number; top?: number; padding?: string }) {
	return { position: 'absolute' as const, left, top, display: 'flex' as const, alignItems: 'center' as const, gap: 2, padding, background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 9, boxShadow: '0 2px 8px rgba(15,23,31,0.08)', font: '12px IBM Plex Sans, sans-serif', zIndex: 7 }
}
const iconButton = { border: 'none', background: 'transparent', cursor: 'pointer', padding: '4px 6px', borderRadius: 5, font: '14px IBM Plex Sans, sans-serif', color: '#495057' }
const toolButton = { width: 44, height: 38, border: 'none', borderRadius: 8, display: 'grid', placeItems: 'center', cursor: 'pointer' }
const pill = { padding: '6px 10px', background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 9, boxShadow: '0 2px 8px rgba(15,23,31,0.08)', font: '12px IBM Plex Sans, sans-serif', cursor: 'pointer' }
const menuButton = { border: 'none', background: 'transparent', textAlign: 'left' as const, padding: '7px 8px', borderRadius: 5, cursor: 'pointer', font: '13px IBM Plex Sans, sans-serif' }
