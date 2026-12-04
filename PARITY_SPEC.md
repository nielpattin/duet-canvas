# Parity spec

This is the measured target for the clean-room engine. It describes the reference,
not the implementation. Values are added only when they are observed in the reference;
do not fill gaps from memory.

## Reference lock

- App: this repository at the `pre-engine` tag, built with the installed tldraw **5.6.0**.
- Browser: Playwright **1.65.1**, Chromium **159.0.8154.6** (v1255), `deviceScaleFactor: 1`.
- Server: `cduet start --port 5859 --data-dir .parity/data`.
- Screenshot of record: `docs/screenshot.png`, 1700×900, light theme, unlicensed watermark visible.
- The reference is a separate checkout. The new engine never imports it.

## Capture

| Property  | Value                                                                        |
| --------- | ---------------------------------------------------------------------------- |
| Viewports | 1700×900 (the reference screenshot), 1440×900, 1280×800                      |
| Themes    | light, dark (system resolved before capture)                                 |
| Fixture   | `parity/seed.ts`, page "Page 1" plus an empty page                           |
| Fonts     | wait for `document.fonts.status === 'loaded'`                                |
| Media     | wait for every `img.complete`                                                |
| Motion    | animations/transitions disabled; caret hidden                                |
| Pointer   | neutral; no hover unless the fixture is a hover state                        |
| Clock     | fixed where the fixture uses time                                            |
| Masks     | tldraw watermark in reference goldens; chat panel body if open; video frames |

Goldens live in `parity/goldens/<fixture>-<theme>-<viewport>.png`.

## Fixture

The seeded page contains: a blue semi-filled rectangle, a green semi-filled
ellipse, an orange semi-filled diamond, a yellow note, straight and elbow arrows
with labels, a gradient media card with a caption, an agent text block, a mark
note, and an answered mark with an agent reply and link arrow.

The default page is `page:page`; the app creates it on first load. The fixture
uses that page so the reference opens on the seeded content without a session
override. A second page, "Empty", is created for the page menu and empty-canvas
states.

## Measured tokens and type

Filled from `parity/spec/reference-styles.json` as the harness records them.
The source of truth is the reference's computed styles, not the tldraw source.

| Token             | Reference value                     | New value                          |
| ----------------- | ----------------------------------- | ---------------------------------- |
| UI font           | IBM Plex Sans (OFL)                 | self-hosted IBM Plex Sans          |
| Canvas draw font  | Shantell Sans Informal (OFL)        | self-hosted Shantell Sans Informal |
| Canvas background | capture                             | `--dc-color-background`            |
| Panel             | capture                             | `--dc-color-panel`                 |
| Text              | capture                             | `--dc-color-text`                  |
| Low border        | capture                             | `--dc-color-low-border`            |
| Grid              | capture (spacing, dot size, colour) | `--dc-grid-*`                      |

## Geometry

- Camera: page→viewport matrix; zoom levels 25, 50, 78, 100, 200, 400%.
- Selection bounds and handles: measured at each zoom.
- Shape geometry: use the records' `x/y/rotation/props`; stroke/fill/dash
  patterns and arrowheads are measured from 2× screenshots.
- Text boxes: measured line breaks and box sizes at 100% and 200%.

## Chrome and interaction states

The matrix is in `PARITY_MATRIX.md`. The required chrome is the default English
UI visible from the reference: page menu, main menu, toolbar and overflow, tool
lock, style panel, share panel, zoom/navigation, help, context menus, toasts,
dialogs, cursors, and the custom marks/chat controls.

## Gates

| Fixture class                  | Pixel gate               | Structure gate                                   |
| ------------------------------ | ------------------------ | ------------------------------------------------ |
| Chrome / static shapes / menus | ≤ 0.10% differing pixels | SSIM ≥ 0.998; rects within 0.5 px; colours exact |
| Text-heavy                     | ≤ 0.25% differing pixels | SSIM ≥ 0.995; line breaks and boxes within 1 px  |
| Overlays / cursors / badges    | ≤ 0.15% differing pixels | SSIM ≥ 0.995; no diff cluster > 2 px radius      |

- Reference-vs-reference must be pixel-identical after masking. Run it whenever
  the harness, browser or fonts change.
- Any diff above 0.02% gets a human review.
- Pixel passes do not replace computed-style and DOM-geometry assertions.
- Thresholds are calibrated in Phase 0 and changed only with a recorded reason.

## Exceptions

The watermark and tldraw branding are excluded by design. Non-English UI,
cross-browser pixel parity and mobile are P1. Any other difference must be in
`PARITY_EXCEPTIONS.md` with a screenshot and a sign-off.
