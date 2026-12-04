# Reachability audit — Phase 0 gate

Date: 2026-11-27. Decision: **GO.** No blocker was found; the remaining work is
large but ordinary engineering with measured references.

## Evidence

| Question                             | Evidence                                                                | Result                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Can the existing database be opened? | `server/src/storage/storage.test.ts`, `server/scripts/storage-spike.ts` | **PASS** — real DB, 507 docs, 832 tombstones, clock preserved, write/delete round-trip |
| Does the new schema match?           | `web/test/engine/schema.test.ts`                                        | **PASS** — web and server serialize identically                                        |
| Do real records render?              | `parity/SPIKE_RENDER.md`, `parity/spikes/render-spike.png`              | **STRUCTURE PASS, STYLE GAP** — 22.2% pixels over 16 delta                             |
| Is text display/editing reachable?   | `parity/SPIKE_TEXT.md`, `parity/spikes/text-proof.json`                 | **PASS** — HTML display + TipTap ProseMirror, exact metrics measured                   |
| Are bound/elbow arrows reachable?    | `parity/SPIKE_ARROW.md`, `parity/spikes/arrow-dom.json`                 | **PASS** — terminal gap, chevron and rounded route measured                            |
| Is undo/transactions wired?          | `web/test/engine/editor.test.ts`, `history.test.ts`                     | **PASS** — 28 engine tests                                                             |
| Are the licenses clean?              | `LICENSES.md`                                                           | **PASS** — runtime set is MIT; reference tldraw is dev-only                            |

The renderer gap is real but localized: semi-fill alpha, text metrics, grid phase,
arrow styling/elbow route, note paper treatment. It is a style-and-geometry
pass, not a missing capability.

## Surface inventory

### Canvas document and interaction

- Geo shapes (rectangle, ellipse, diamond, triangle, cloud, star, docs, etc.),
  notes, text, arrows, draw, highlight, frames, lines, images, video.
- Selection, multi-select, marquee, resize, rotate, snapping, nudging, grouping,
  locking, order, alignment, duplicate, delete.
- Hand/zoom tools, camera pan/zoom/fit, grid modes.
- Text, note and caption editing with wrapping, grow and IME.
- Undo/redo, keyboard shortcuts, clipboard, context menu, exports.
- Pages: create, rename, delete, reorder, switch; per-page camera/selection.
- Styles panel and rich-text commands for every style property.
- Presence: live cursors and collaborator state in a shared room.

### Duet custom surface

- Mark tool, marks, answered marks, region marks, replies, Ask badge.
- `OpenMarksPill`, agent badges, pair outline.
- Media cards with image/video, captions and upload flows.
- Chat panel, theme bridge, context push, session restore.
- Mark context-menu actions and tidy rules.

### What is explicitly out

- tldraw watermark, branding, "what's new" and help links to tldraw.com: removed
  by requirement.
- Mobile/touch input, Safari/Firefox pixel gates: P1. Desktop Chromium is the P0
  target.
- IME composition: P1, but the editor must not block composition.
- Export: reachable through the default main menu; implement PNG/SVG/JSON at
  Phase 6 unless the user narrows the scope. Hiding a visible menu item is not a
  parity pass.

## Risk register

| Risk                    | Why                                        | Mitigation                                                                                        |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Visual style drift      | Text, roughness, grid phase, fills         | Pixel gates per fixture; measured DOM constants; tune in the renderer phase                       |
| Elbow arrow routing     | Obstacle avoidance and rounded corners     | Route in engine geometry with the measured 13.5 px terminal gap and 7 px corners; matrix fixtures |
| Interaction correctness | Transform, rotate, snapping, undo grouping | Model-state assertions in Playwright, not only pixels                                             |
| Sync and undo races     | Optimistic puts, acks, reconnect           | Server-owned clock; explicit transaction diff; room tests with two clients                        |
| Text measurement/IME    | Wrapping and caret in ProseMirror          | TipTap + measured styles; composition test in P1                                                  |
| Performance             | Large pages, culling, rich text            | Cull by viewport, memoize text; measure in Phase 9                                                |

## Gate decision

- Proceed to Phase 2 (sync and storage cutover) and Phase 3 (renderer), keeping
  the visual gates as the hard stop.
- The reference server remains the ground truth for screenshots and DOM
  measurements. It is never a runtime dependency.
- The cutover is reversible through the `engine` branch until the Phase 9
  rollback rehearsal.
