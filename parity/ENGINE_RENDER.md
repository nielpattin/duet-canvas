# Engine static renderer — first result

The engine renderer reads the same fixture records through `CanvasEditor` and
the shared `Store`, not a hand-built fixture shape list. It renders the page
with a camera, culls off-screen shapes and uses HTML for text.

## Measured result

- Fixture: `web/src/engine/spike/fixture.json`, page camera `(0, 0, 1)`.
- Viewport: `1700 x 900`.
- Comparison crop: `(60, 60, 700, 450)` of the reference app and the engine.
- `mean abs error`: **12.23 / 255**
- pixels over 16 delta: **10.73%**
- pixels over 32 delta: **9.66%**

The previous SVG-only spike measured 22.19% over 16 delta. The remaining gap is
mostly typography weight/scale, arrow label placement, grid density and the
absent app chrome.

Evidence: `parity/spikes/engine-render.png`,
`parity/spikes/engine-diff.png`.

`pnpm test:render` re-captures the fixture and compares the committed reference
crop. It currently gates at mean < 14, over-16 < 13% and over-32 < 11%; this is
a regression gate, not the strict parity gate from `PARITY_SPEC.md`.

## Implemented

- `ShapeUtil` base with geo, note, text, media-card, arrow and draw renderers.
- Page traversal by parent chain; child shapes inherit absolute position.
- Culling against the camera viewport with a page-space margin.
- HTML text/notes/captions using the measured IBM Plex Sans and Shantell Sans
  metrics; SVG geometry for shapes and arrows.
- Terminal gap and open chevron geometry from Spike 3.
- Draw segments decoded through the MIT `b64Vecs` data layer.
- Media-card image/video plus caption strip.

## Gaps

- Toolbar, style panel, menus, pages, zoom, chat and mark UI are not mounted.
- `draw` uses a plain path: no pressure width, jitter or fill.
- Elbows use rounded three-segment paths; the reference route still differs.
- Text marks (bold/italic/links/lists) render, but measured auto-grow and
  every TipTap mark are not complete.
- Image/video assets, frames, lines, highlights, embeds and bookmarks have
  first-pass renderers; their reference styling is not yet checked.
- Grid phase and theme palettes need the camera-aware CSS.

This is a static-renderer checkpoint, not a visual parity pass.

## Live engine app

`/engine-app.html` mounts the same renderer over the new sync client and room.
It loads the server snapshot, applies remote updates, and shows the real canvas
including uploaded media. Evidence: `parity/spikes/engine-app.png`.

It has no toolbar, selection, tools or editing yet; the camera is fixed at 1:1.
