import { useCallback, useEffect, useState } from 'react'
import { useValue } from '@tldraw/state-react'
import type { TLPageId, TLRecord } from '@tldraw/tlschema'
import { CanvasEditor } from '../editor.ts'
import { createCanvasStore } from '../model/store.ts'
import { SyncClient } from '../sync/client.ts'
import { InteractiveCanvas } from '../interaction/InteractiveCanvas.tsx'

// The only direct useEffect is this reusable mount hook.
function useMountEffect(effect: () => void | (() => void)) {
	// eslint-disable-next-line react-hooks/exhaustive-deps
	useEffect(effect, [])
}

function useViewportSize() {
	const [size, setSize] = useState({ width: 0, height: 0 })
	const ref = useCallback((node: HTMLDivElement | null) => {
		if (!node) return
		const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight })
		measure()
		const observer = new ResizeObserver(measure)
		observer.observe(node)
		return () => observer.disconnect()
	}, [])
	return { ref, ...size }
}

export function EngineApp() {
	const [editor] = useState(() => {
		const store = createCanvasStore()
		return new CanvasEditor(store)
	})
	const viewport = useViewportSize()

	useMountEffect(() => {
		const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
		const sessionId = localStorage.getItem('duet-canvas:engine-session') ?? crypto.randomUUID()
		localStorage.setItem('duet-canvas:engine-session', sessionId)
		const client = new SyncClient({
			url: `${protocol}://${location.host}/connect?sessionId=${sessionId}`,
			store: editor.store,
		})
		const stop = editor.store.listen(() => {
			const pages = editor.store
				.allRecords()
				.filter((record): record is TLRecord & { typeName: 'page' } => record.typeName === 'page')
			if (!pages.some((page) => page.id === editor.currentPageId.get()) && pages[0]) {
				editor.currentPageId.set(pages[0].id as TLPageId)
			}
		}, { scope: 'document' })
		return () => {
			stop()
			client.close()
			editor.store.dispose()
		}
	})

	return (
		<div ref={viewport.ref} style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
			<InteractiveCanvas editor={editor} width={viewport.width} height={viewport.height} />
		</div>
	)
}
