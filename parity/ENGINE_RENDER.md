# Engine static renderer — first result

The engine renderer reads the same fixture records through `CanvasEditor` and
the shared `Store`, not a hand-built fixture shape list. It renders the page
with a camera, culls off-screen shapes and uses HTML for text.

## Measured result

- Fixture: `web/src/engine/spike/fixture.json`, page camera `(0, 0, 1)`.
- Viewport: `1700 x 900`.
- Comparison crop: `(60, 60, 700, 450)` of the reference app and the engine.
- `mean abs error`: **2.08 / 255**
- pixels over 16 delta: **2.75%**
- pixels over 32 delta: **1.80%**

The first store-driven pass measured 12.23 / 10.73% / 9.66%. Exact Shantell Sans
Informal metrics, IBM Plex Medium for sans labels, geo stroke weights and the
0.125 px page-origin offset brought the crop to 2.08 / 2.75% / 1.80%. The grid
is now the reference's four-step SVG pattern algorithm with the same spacing,
dot radius and zoom opacity thresholds; empty background patches are
pixel-identical at 100% in light and dark. The remaining gap is the reference's
hand-drawn stroke jitter and the app chrome.

Evidence: `parity/spikes/engine-render.png`,
`parity/spikes/engine-diff.png`.

`pnpm test:render` re-captures the fixture and compares the committed reference
crop. It currently gates at mean < 8, over-16 < 9% and over-32 < 6%; this is a
regression gate, not the strict parity gate from `PARITY_SPEC.md`.

## Implemented

- `ShapeUtil` base with geo, note, text, media-card, arrow and draw renderers.
- Page traversal by parent chain; child shapes inherit absolute position.
- Culling against the camera viewport with a page-space margin.
- HTML text/notes/captions using IBM Plex Sans Medium and the reference's
  Shantell Sans Informal instance; SVG geometry for shapes and arrows.
- Terminal gap and open chevron geometry from Spike 3.
- Circular arc routes through the reference's measured circle, start/end
  arrowhead styles, and the full start/middle/end handle set.
- Arrow creation binds both terminals to the shapes under the drag, and the
  handle drags update/remove those bindings.
- The arrow tool (`a`), endpoint handles, middle bend handle, and a query-only
  head/route matrix at `/engine.html?arrows=1`.
- Draw (`d`), line (`l`), highlight (`g`), eraser (`e`), laser (`k`), frame (`f`),
  text (`t`), note (`n`), image and extra geo tools.
- A reference-sized style panel applies colour, fill, dash and size to the selection;
  TipTap supplies bold/italic/underline rich-text commands while editing.
- Draw segments decoded through the MIT `b64Vecs` data layer.
- Media-card image/video plus caption strip.

## Chrome (Phase 7, partial)

`/engine-app.html` and the fixture mount a compact chrome: page picker, undo/redo,
delete/duplicate, item and mark counts, Agent chat button, tool bar, zoom
controls, tool lock, light/dark/system selection, and the style panel. The canvas
theme switches the paper, grid, shape fills, note fills, labels and chrome
surfaces. Evidence: `parity/spikes/engine-chrome.png`, `parity/spikes/engine-dark.png`.

Marks can be created from the selection (`Ctrl+M`), producing the pink note,
dashed region, link arrow and ask badge; open marks colour the status pill and
the badge jumps to the next mark. Image drops/pastes upload through `/uploads`
and can be converted to a media card from the context menu. Session page/camera
state restores on reload, and the live app pushes `/api/context` plus a
`duet-theme` message bridge.

## Gaps

- `draw` and geo outlines use a plain path: no reference hand-drawn jitter.
- Elbows use rounded three-segment paths; the reference route still differs
  where shape geometry chooses a non-midpoint elbow.
- Text marks (bold/italic/links/lists) render, but measured auto-grow and
  every TipTap mark are not complete.
- Image/video assets, frames, lines, highlights, embeds and bookmarks have
  first-pass renderers; their reference styling is not yet checked.
- The strict `PARITY_SPEC.md` pixel gate is still unmet; chrome icons and
  hand-drawn jitter remain visible differences.

This is a static-renderer checkpoint, not a visual parity pass.

## Live engine app

`/engine-app.html` mounts the same renderer over the new sync client and room.
It loads the server snapshot, applies remote updates, and shows the real canvas
including uploaded media. Evidence: `parity/spikes/engine-app.png`.

Selection, marquee, shape drag, resize, rotation, snapping, undo, hand pan and
zoom are wired; the camera starts at 1:1. Double-clicking a note or text shape
opens a TipTap overlay in the shape's own font and scale, saved as a history entry;
media-card captions get an inline input on the same contract. Copy/cut/paste,
duplicate, select-all, arrow nudging and a Duplicate/Copy/Cut/Delete context menu
are wired to the same history and selection contract.

Evidence: `parity/spikes/engine-select.png`, `parity/spikes/engine-transform.png`,
`parity/spikes/engine-arc.png`, `parity/spikes/engine-arrows.png`.
