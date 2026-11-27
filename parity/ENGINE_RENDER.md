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
- Elbows are sharp three-segment paths, not the measured rounded route.
- Text marks (bold/italic), links, lists and measured auto-grow are partial.
- Frames, lines, highlights, embeds, image/video assets and bookmark shapes
  are not registered yet.
- Grid phase and theme palettes need the camera-aware CSS.

This is a static-renderer checkpoint, not a visual parity pass.
