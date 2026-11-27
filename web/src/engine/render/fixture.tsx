import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/shantell-sans/500.css'
import { createRoot } from 'react-dom/client'
import type { TLPageId, TLRecord } from '@tldraw/tlschema'
import fixture from '../spike/fixture.json'
import { CanvasEditor } from '../editor.ts'
import { createCanvasStore } from '../model/store.ts'
import { InteractiveCanvas } from '../interaction/InteractiveCanvas.tsx'

const store = createCanvasStore()
store.put(fixture as unknown as TLRecord[])
const editor = new CanvasEditor(store)
editor.currentPageId.set('page:page' as TLPageId)
editor.camera.set({ x: 0, y: 0, z: 1 })

createRoot(document.getElementById('root')!).render(
	<InteractiveCanvas editor={editor} width={1700} height={900} />
)
