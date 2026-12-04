# Load and accessibility smoke

Captured 2026-11-27 against the built app on `http://127.0.0.1:5859/`
(Chromium, 1700×900, desktop, cold page).

| Metric                             | Result  |
| ---------------------------------- | ------- |
| DOMContentLoaded                   | 86 ms   |
| Load                               | 87 ms   |
| First paint                        | 132 ms  |
| First contentful paint             | 132 ms  |
| Engine canvases                    | 1       |
| Buttons without an accessible name | 0 of 19 |
| Images without `alt`               | 0       |

This is a smoke test, not a full Lighthouse/axe audit. Full-page evidence:
`parity/spikes/engine-full.png`.

Visual evidence remains the canvas crop gate in `parity/ENGINE_RENDER.md`
(mean 2.08, over-16 2.75%, over-32 1.80%) plus the full-page light/dark audit in
`parity/AUDIT.md`. The strict gate is not signed off.
