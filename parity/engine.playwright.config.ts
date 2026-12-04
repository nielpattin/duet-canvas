import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

export default defineConfig({
  testDir: ".",
  testMatch: /engine\.spec\.ts/,
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1700, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "light",
  },
  webServer: {
    command: "npx vite --port 4173 --host 127.0.0.1",
    url: "http://127.0.0.1:4173/engine.html",
    cwd: resolve(root, "web"),
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
