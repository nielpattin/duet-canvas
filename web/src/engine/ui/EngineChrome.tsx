import { useRef, useState } from 'react'
import { useValue } from '@tldraw/state-react'
import type { TLShape } from '@tldraw/tlschema'
import type { CanvasEditor } from '../editor.ts'
import { zoomAtViewportPoint } from '../model/camera.ts'
import { createPage, sortedPages } from '../model/page.ts'
import { cloneShapes } from '../interaction/clipboard.ts'
import { ChatToggle } from '../../chat/ChatPanel.tsx'
import { setDarkMode } from '../../chat/theme.ts'
import { useMountEffect } from '../react/useMountEffect.ts'

const TOOLS: Array<[string, string]> = [
	['select', 'Select'],
	['hand', 'Hand'],
	['eraser', 'Eraser'],
	['arrow', 'Arrow'],
	['text', 'Text'],
	['note', 'Note'],
	['image', 'Image'],
]

const MORE_TOOLS: Array<[string, string]> = [
	['line', 'Line'],
	['highlight', 'Highlight'],
	['frame', 'Frame'],
	['laser', 'Laser'],
	['geo:rectangle', 'Rectangle'],
	['geo:ellipse', 'Ellipse'],
	['geo:diamond', 'Diamond'],
]

const PRIMARY_TOOLS = new Set(['select', 'hand', 'draw', 'eraser'])

function ToolIcon({ id, size = 18 }: { id: string; size?: number }) {
	const common = {
		width: size,
		height: size,
		viewBox: '0 0 20 20',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.5,
		strokeLinecap: 'round' as const,
		strokeLinejoin: 'round' as const,
		'aria-hidden': true,
	}
	if (id === 'select') {
		return (
			<svg {...common}>
				<path d="M5 3.5 15.8 10.7 10.9 11.7 8.9 16.3Z" fill="currentColor" />
			</svg>
		)
	}
	if (id === 'hand') {
		return (
			<svg {...common}>
				<path d="M7.3 10.6V5.7a1.1 1.1 0 012.2 0v3.6M9.5 9.3V4.7a1.1 1.1 0 012.2 0v4.5M11.7 9.2V5.8a1.1 1.1 0 012.2 0v4.2M13.9 9.6V7.2a1.1 1.1 0 012.2 0v4.7c0 3-2.1 5.2-5.1 5.2h-1.1c-1.5 0-2.7-.6-3.7-1.8l-2-2.6a1.25 1.25 0 012-1.5l1.1 1.4" />
			</svg>
		)
	}
	if (id === 'eraser') {
		return (
			<svg {...common}>
				<path d="M4.6 12.9 10.9 6.6l4.5 4.5-6.3 6.3H6.5z" fill="currentColor" fillOpacity=".12" />
				<path d="M4.5 18h15M9.2 8.3l4.5 4.5" />
			</svg>
		)
	}
	if (id === 'arrow') {
		return (
			<svg {...common}>
				<path d="M4 16 16 4M9.2 4H16v6.8" />
			</svg>
		)
	}
	if (id === 'text') {
		return (
			<svg {...common}>
				<path d="M4 5h12M10 5v11M6.8 16h6.4" />
			</svg>
		)
	}
	if (id === 'note') {
		return (
			<svg {...common}>
				<path d="M5 4h8l3 3v9H5z" fill="currentColor" fillOpacity=".12" />
				<path d="M13 4v3h3" />
			</svg>
		)
	}
	if (id === 'image') {
		return (
			<svg {...common}>
				<rect x="4" y="5" width="12" height="10" rx="1" />
				<path d="M4 12l3-3 3 3 2-2 4 5M13 8a1 1 0 100-2 1 1 0 000 2" />
			</svg>
		)
	}
	if (id === 'line') {
		return (
			<svg {...common}>
				<path d="M4.5 16 15.5 4" />
				<circle cx="4.5" cy="16" r="1.3" fill="currentColor" stroke="none" />
				<circle cx="15.5" cy="4" r="1.3" fill="currentColor" stroke="none" />
			</svg>
		)
	}
	if (id === 'highlight') {
		return (
			<svg {...common}>
				<path d="M5 16.5h6.5M15.5 4.5l-2-2-8 8 1.5 3.5 3.5 1.5z" fill="currentColor" fillOpacity=".12" />
			</svg>
		)
	}
	if (id === 'frame') {
		return (
			<svg {...common}>
				<path d="M4 7h12v9H4zM7 7V4h7v3" />
			</svg>
		)
	}
	if (id === 'laser') {
		return (
			<svg {...common}>
				<path d="M4 16c3.5-6 7.5-9 12-9" />
				<path d="M14.5 4v3M13 5.5h3M16.5 8v2M15.5 9h2" />
			</svg>
		)
	}
	if (id === 'geo:rectangle') {
		return (
			<svg {...common}>
				<rect x="4" y="5" width="12" height="10" rx="1" />
			</svg>
		)
	}
	if (id === 'geo:ellipse') {
		return (
			<svg {...common}>
				<ellipse cx="10" cy="10" rx="6.5" ry="5" />
			</svg>
		)
	}
	if (id === 'geo:diamond') {
		return (
			<svg {...common}>
				<path d="M10 3.8 16.2 10 10 16.2 3.8 10z" />
			</svg>
		)
	}
	if (id === 'more') {
		return (
			<svg {...common}>
				<circle cx="4.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
				<circle cx="10" cy="10" r="1.2" fill="currentColor" stroke="none" />
				<circle cx="15.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
			</svg>
		)
	}
	if (id === 'lock') {
		return (
			<svg {...common}>
				<rect x="5" y="9" width="10" height="8" rx="1.5" />
				<path d="M7.5 9V6.5a2.5 2.5 0 015 0V9" />
			</svg>
		)
	}
	return (
		<svg {...common}>
			<circle cx="10" cy="10" r="6" />
		</svg>
	)
}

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
	const showToolLock = !PRIMARY_TOOLS.has(tool)
	const extraToolActive = MORE_TOOLS.some(([id]) => id === tool)
	useMountEffect(() => {
		const pickImage = () => fileInput.current?.click()
		window.addEventListener('duet-pick-image', pickImage)
		return () => window.removeEventListener('duet-pick-image', pickImage)
	})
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
			<div data-engine-toolbar data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ position: 'absolute', left: '50%', bottom: 8, transform: 'translateX(-50%)', height: 48, boxSizing: 'border-box', display: 'flex', gap: 4, padding: 4, maxWidth: 'calc(100vw - 24px)', overflow: 'visible', background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, boxShadow: '0 8px 24px rgba(15,23,31,0.12)', zIndex: 6 }}>
				{TOOLS.map(([id, label]) => (
					<button key={id} data-tool={id} data-tooltip={label} aria-label={label} onClick={() => setTool(id)} className="engine-tool-button" style={{ ...toolButton, background: tool === id ? (dark ? '#173a5e' : '#e7f5ff') : 'transparent', color: tool === id ? (dark ? '#74c0fc' : '#1c7ed6') : (dark ? '#dee2e6' : '#495057') }}>
						<ToolIcon id={id} />
					</button>
				))}
				<button data-tool="more" data-tooltip="More tools" aria-label="More tools" onClick={() => setToolsMenu((value) => !value)} className="engine-tool-button" style={{ ...toolButton, background: extraToolActive ? (dark ? '#173a5e' : '#e7f5ff') : 'transparent', color: extraToolActive ? (dark ? '#74c0fc' : '#1c7ed6') : (dark ? '#dee2e6' : '#495057') }}>
					<ToolIcon id="more" />
				</button>
				{showToolLock && (
					<>
						<span aria-hidden style={{ width: 1, height: 24, alignSelf: 'center', background: dark ? '#343a40' : '#e9ecef', margin: '0 2px' }} />
						<button data-tool-lock data-tooltip={locked ? 'Unlock tool' : 'Lock tool'} aria-label={locked ? 'Unlock tool' : 'Lock tool'} aria-pressed={locked} onClick={() => editor.isToolLocked.set(!locked)} className="engine-tool-button" style={{ ...toolButton, width: 32, background: locked ? (dark ? '#173a5e' : '#e7f5ff') : 'transparent', color: locked ? (dark ? '#74c0fc' : '#1c7ed6') : (dark ? '#dee2e6' : '#495057') }}>
							<ToolIcon id="lock" size={17} />
						</button>
					</>
				)}
			</div>
			{toolsMenu && (
				<div data-tools-menu data-dark={dark} onPointerDown={(event) => event.stopPropagation()} style={{ ...chromeBar({ padding: '5px' }), left: '50%', top: 'auto', bottom: 58, transform: 'translateX(-50%)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, minWidth: 230 }}>
					{MORE_TOOLS.map(([id, label]) => (
						<button key={id} data-more-tool={id} onClick={() => { setTool(id); setToolsMenu(false) }} style={{ ...menuButton, display: 'flex', alignItems: 'center', gap: 7 }}><ToolIcon id={id} size={16} /><span>{label}</span></button>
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
							['A / T / N / I', 'Arrow / text / note / image'],
							['L / G / F', 'Line / highlight / frame'],
							['R / O', 'Rectangle / ellipse'],
							['E / K', 'Eraser / laser'],
							['Shift+L', 'Toggle tool lock'],
							['Space', 'Hold to pan'],
							['Right/middle drag', 'Pan'],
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
