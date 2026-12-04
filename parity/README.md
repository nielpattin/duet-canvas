# Parity harness

The harness builds a deterministic canvas, serves the reference app on an
isolated port/data dir, and compares screenshots at fixed viewports and themes.

## Commands

```sh
bun run parity:seed          # rewrite .parity/data with the fixture
bun run test:visual:update   # seed + capture reference goldens
bun run test:visual          # seed + compare against the goldens
```

With the reference server up, the live DOM can be measured directly:

```sh
bun run parity:arrows        # bound/elbow arrow paths
bun run parity:text          # text display and TipTap editing metrics
```

`test:visual` and `test:visual:update` start the reference server through
Playwright's `webServer` on port 5859. Run them from the repository root.

If a reference server is already running on 5859, Playwright reuses it; stop it
first if you need a reseed. The user's server on 5858 is never touched.

## Layout

```
parity/seed.ts                 fixture via the real server shape API
parity/playwright.config.ts    browser, viewports, webServer, thresholds
parity/capture.spec.ts         reference capture/compare
parity/goldens/                committed reference PNGs
.parity/data/                  throwaway SQLite DB + uploads (ignored)
```

## Adding a fixture

1. Add the scene to `seed.ts` with explicit page coordinates.
2. Add a case to `capture.spec.ts` only when the new engine can render the same
   scene; a golden without a new-engine counterpart is not parity.
3. Capture with `test:visual:update`, inspect the diff, then commit the golden.
4. Add the row to `PARITY_MATRIX.md`.

The reference server is tldraw-licensed. It is a development tool, not a runtime
dependency; see `LICENSES.md`.
