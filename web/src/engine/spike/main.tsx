import '@fontsource/shantell-sans/500.css'
import { createRoot } from 'react-dom/client'
import { SpikeCanvas } from './Canvas.tsx'
import './spike.css'

createRoot(document.getElementById('root')!).render(<SpikeCanvas />)
