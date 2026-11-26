import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const SERVER = 'http://127.0.0.1:5858'

export default defineConfig({
	plugins: [react()],
	build: {
		rollupOptions: {
			input: {
				main: new URL('index.html', import.meta.url).pathname,
				'engine-spike': new URL('engine-spike.html', import.meta.url).pathname,
			},
		},
	},
	server: {
		proxy: {
			'/connect': { target: SERVER, ws: true },
			'/chat': { target: SERVER, ws: true },
			'/api': SERVER,
			'/uploads': SERVER,
		},
	},
})
