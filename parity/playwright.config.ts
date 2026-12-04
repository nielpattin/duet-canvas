import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PARITY_PORT ?? 5859);

export default defineConfig({
  testDir: ".",
  testMatch: /capture\.spec\.ts/,
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  snapshotPathTemplate: "{testDir}/goldens/{arg}{ext}",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1700, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    trace: "off",
  },
  webServer: {
    command: `node bin/cduet.mjs start --port ${port} --data-dir "${resolve(root, ".parity/data")}"`,
    url: `http://127.0.0.1:${port}/api/chat/status`,
    cwd: root,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      // Reference re-captures drift by ~1px on canvas edges because tldraw's
      // initial camera fit depends on the layout pass. This bound only keeps
      // the reference self-check from failing on its own noise; the new-engine
      // gates in PARITY_SPEC.md are separate and stricter.
      maxDiffPixels: 20_000,
      threshold: 0.2,
    },
  },
});
