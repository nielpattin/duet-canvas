import react from "@vitejs/plugin-react";
import process from "node:process";
import { defineConfig, lazyPlugins } from "vite-plus";

const SERVER = process.env.VITE_SERVER ?? "http://127.0.0.1:5858";

export default defineConfig({
  plugins: lazyPlugins(() => [react()]),
  build: {
    rollupOptions: {
      input: {
        main: new URL("index.html", import.meta.url).pathname,
        "engine-spike": new URL("engine-spike.html", import.meta.url).pathname,
        engine: new URL("engine.html", import.meta.url).pathname,
        "engine-app": new URL("engine-app.html", import.meta.url).pathname,
      },
    },
  },
  server: {
    proxy: {
      "/connect": { target: SERVER, ws: true },
      "/chat": { target: SERVER, ws: true },
      "/api": SERVER,
      "/uploads": SERVER,
    },
  },
});
