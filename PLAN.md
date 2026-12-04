# PLAN — Replace tldraw with an in-house canvas engine (keeping the tlschema data model)

- **Status:** draft for approval
- **Date:** 2026-11-27
- **Target:** `duet-canvas`
- **Decision:** remove the tldraw-licensed runtime; keep the MIT data layer; rebuild the editor, UI and sync in-house; reach **pixel-level visual parity** with the current product.

> **The point of this plan is ownership, not a redesign.** The finished app must look and feel like the app in `docs/screenshot.png` today — same chrome, typography, spacing, colors, icons, shape rendering, selection states and menus — minus the tldraw watermark and the tldraw name. Everything else stays: the document format, the MCP/agent contract, the chat panel, marks, media cards and the existing look.

---

## 0. TL;DR

- **Keep** the MIT tldraw packages: `@tldraw/tlschema`, `@tldraw/store`, `@tldraw/state`, `@tldraw/state-react`, `@tldraw/utils`, `@tldraw/validate` (all verified MIT in the installed 5.6.0 packages).
- **Replace** the tldraw-licensed packages: `tldraw`, `@tldraw/editor`, `@tldraw/sync`, `@tldraw/sync-core`, `@tldraw/driver`.
- **Reuse** proven MIT building blocks that tldraw itself uses: TipTap 3 / ProseMirror for rich text, Radix UI for menus/dialogs/tooltips, `rbush` for viewport culling, `classnames`.
- **Keep the on-disk format** (`documents` / `objects` / `tombstones` / `metadata`, UTF-8 JSON records, monotonic clock). Existing `canvas.db` files open in place; `StoreSchema.migrateStorage` may upgrade an older `metadata.schema`, but there is no record export/import or format conversion for the current format.
- **Keep the server contract**: `server/src/mcp.ts` stays; `server/src/shapes.ts` changes only its transaction-type import. The new storage/room implements the same transaction and clock API.
- **Visual parity is a hard gate**, verified against golden screenshots of the current tldraw app at fixed fixtures, viewports, themes and interaction states. No "close enough", no redesign.
- **Realistic cost:** 6.5–8.5 months for one experienced engineer for full parity; 3.5–4.5 months with 2–3 devs on optimistic parallel tracks. A reduced "product surface" cut is cheaper but does not satisfy "exactly the same".
- **Decision gate after the Phase 0 spikes:** if arrow geometry + text editing + selection transforms cannot be matched within the parity budget, stop and either buy the tldraw licence or narrow the goal. Do not discover this in month four.

---

## 1. Definition of done

The migration is done only when all of these are true:

1. **Dependency:** `pnpm why tldraw`, `pnpm why @tldraw/editor`, `pnpm why @tldraw/sync`, `pnpm why @tldraw/sync-core` and `pnpm why @tldraw/driver` return nothing. Only MIT `@tldraw/*` packages remain.
2. **Visual parity:** every fixture in the parity matrix (§6.2 and Appendix C) passes the pixel/geometry gates in both light and dark themes at 1700×900 (the reference screenshot), 1440×900 and 1280×800, with a human sign-off on the diff images.
3. **Behaviour:** the interaction suite (§9) passes: create/edit/move/resize/rotate every shape; arrows bind/unbind; text and note editing; undo/redo; copy/paste; pages; menus; keyboard shortcuts; marks/media cards.
4. **Data:** a copy of a real `canvas.db` opens, validates and renders every record; the new server reads **and writes** the same format; a write/reopen round-trip produces identical records.
5. **MCP:** `pnpm --filter server test` and `pnpm --filter server test:agents` pass; the same agent scenario against old and new servers produces the same final records and the same human-readable tool output (clock numbers excluded).
6. **Build and performance:** `pnpm --filter web build` passes (the server serves `web/dist`); against the reference on the same machine, pan/zoom at 1,000 shapes stays ≥ 55 fps median, initial render of the fixture is not more than 20% slower, and there is no memory blow-up.
7. **No watermark, no tldraw branding, no tldraw code/assets/CSS/translations.** All icons original; fonts are upstream OFL (IBM Plex, Shantell Sans) with notices; licence/provenance file exists.
8. **Docs:** `README.md` no longer says "built on tldraw"; `PLAN.md`, `PARITY_SPEC.md`, `LICENSES.md` and the parity report are current; the screenshot is regenerated from the new app.
9. **Rollback is possible until the cutover:** the old build and a database backup exist, and the cutover is one revert away.

---

## 2. Non-goals and explicit exceptions

The goal is visual/behavioural continuity, not a blanket reimplementation of every tldraw feature. The following are **not** in threshold scope unless the Phase 0 reachability audit finds them visible in the current app:

- **tldraw watermark / "Get a license for production" / tldraw logo and brand** — removed by design.
- Debug panels, tldraw's internal examples, tldraw.com-only surfaces.
- Non-English translations. The UI stays English. If the language menu is reachable, it is captured in the exceptions list; adding full i18n is a separate project.
- Cross-browser pixel parity. Phase 0 locks Chromium (the app's local target); Firefox/WebKit become P1 after the cutover.
- Mobile/tablet parity. The current app is desktop-first; responsive behaviour is P1. The desktop breakpoints that are visible at 1700/1440/1280 are in scope.
- New features, redesigns, "while we're here" cleanups. **Feature freeze for the duration.**
- The chat panel is already ours and does not change; it is masked in pixel diffs and tested separately for theme and layout.

Any other deviation is added to `PARITY_EXCEPTIONS.md` with a screenshot, a reason and a sign-off. No silent exceptions.

---

## 3. What exists today

### 3.1 Runtime

- `web/src/App.tsx` mounts `<Tldraw>` with `useSync`, custom `shapeUtils`, a custom tool, UI overrides, a custom SharePanel/Toolbar/ContextMenu and `InFrontOfTheCanvas` badges.
- tldraw supplies the editor, all default shapes, all tools, rich text, selection/transform, undo, camera, assets, pages, menus, toolbar, style panel, zoom, help, toasts, dialogs, cursors and CSS.
- `server/src/room.ts` is a 20-line `TLSocketRoom` + `SQLiteSyncStorage`; `server/src/shapes.ts` (1,319 lines) is written against `@tldraw/tlschema` records; `server/src/mcp.ts` (361 lines) is the agent surface; `server/src/layout.ts` (187 lines) is pure geometry and survives.
- The document is tldraw records stored directly in SQLite. The agent and the browser both edit the same records; a clock drives `get_changes`.

### 3.2 Custom, tldraw-specific code to port

| File                      | Lines | What it does                                   |
| ------------------------- | ----: | ---------------------------------------------- |
| `web/src/App.tsx`         |   155 | Wiring, assets, overrides, session restore     |
| `web/src/marks.ts`        |   252 | Mark/region/reply rules and creation           |
| `web/src/markAssist.tsx`  |   217 | Ask badge, actions, context-menu items, pill   |
| `web/src/mediaCard.tsx`   |   204 | Media card shape + user-media conversion       |
| `web/src/AgentBadges.tsx` |    95 | Spark badges, pair outlines                    |
| `web/src/MarkTool.ts`     |    27 | Mark tool state node                           |
| `server/src/shapes.ts`    | 1,319 | MCP shape model, layout, badges, arrows, media |
| `server/src/mcp.ts`       |   361 | MCP tools, instructions, clock                 |
| `server/src/mediaCard.ts` |    41 | Shared media-card schema                       |
| `server/src/room.ts`      |    20 | Sync room + SQLite storage                     |

The custom code is MIT and stays ours; the tldraw APIs it calls are the porting surface (§Appendix A).

### 3.3 Scale of what is being replaced

From the installed source maps (rough, includes comments/types):

- `@tldraw/editor`: ~41.8k source lines.
- `tldraw` (UI + shape utils + tools): ~62.2k source lines.
- `@tldraw/sync-core`: ~7.9k source lines.
- **~112k source lines total.**

The arrow module alone (shape util + elbow routing + tool states + tests) is ~7.6k lines; the geo/note/text/draw modules ~6.7k; the UI ~6k in the files inspected. This is why the estimate is months, not weeks.

### 3.4 Data format (verified from a live `canvas.db`)

```sql
CREATE TABLE documents (id TEXT PRIMARY KEY, state BLOB NOT NULL, lastChangedClock INTEGER NOT NULL);
CREATE TABLE objects    (id TEXT PRIMARY KEY, state BLOB NOT NULL, lastChangedClock INTEGER NOT NULL); -- object lane, empty in this app
CREATE TABLE tombstones (id TEXT PRIMARY KEY, clock INTEGER NOT NULL);
CREATE TABLE metadata (
  migrationVersion INTEGER NOT NULL,
  documentClock INTEGER NOT NULL,
  tombstoneHistoryStartsAtClock INTEGER NOT NULL,
  schema TEXT NOT NULL
);
```

- `state` is UTF-8 JSON of a tldraw record; records are validated by `@tldraw/tlschema`.
- `objects` is the object-store lane used by sync-core; it is empty in this app. Read it, preserve it, and either implement it fully or fail loudly if it is ever non-empty.
- `metadata.schema` is the serialized store schema (schemaVersion 2, migration sequences).
- `metadata.documentClock` is the monotonic clock; tombstones track deletions.
- This format is a **compatibility contract**: the new server reads and writes the current (`migrationVersion: 3`) format directly. There is no export/import step; the store schema is migrated in place by `StoreSchema.migrateStorage`, and pre-v3 storage versions are migrated or refused (§7.1).

### 3.5 Fonts (verified)

- UI: **IBM Plex Sans**; serif/mono variants for text styles.
- Canvas "draw" font: **Shantell Sans**.
- Both are **SIL OFL 1.1**, so we can self-host the upstream fonts and keep the exact typography. Do not copy tldraw's renamed/subset files blindly; use upstream files (or our own OFL-compliant subset) and verify metrics against the reference.

---

## 4. Keep vs replace

### 4.1 Keep — MIT packages (verified in `node_modules`)

| Package               | Version | Licence | We use it for                                                                                                        |
| --------------------- | ------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| `@tldraw/tlschema`    | 5.6.0   | MIT     | Records, shape props, bindings, assets, pages, rich text type, validators, IDs, migrations                           |
| `@tldraw/store`       | 5.6.0   | MIT     | `Store`, `RecordType`, `RecordsDiff`, `applyDiff`, `extractingChanges`, side effects, snapshots, migrations, queries |
| `@tldraw/state`       | 5.6.0   | MIT     | Atoms, `react`, `computed`, transactions                                                                             |
| `@tldraw/state-react` | 5.6.0   | MIT     | `useValue` / React bindings                                                                                          |
| `@tldraw/utils`       | 5.6.0   | MIT     | Fractional index keys, sorting, object/array helpers, media type helpers                                             |
| `@tldraw/validate`    | 5.6.0   | MIT     | `T` validators used by shape/schema definitions                                                                      |

`@tldraw/tlschema` depends only on the MIT packages above. Pin all six to `5.6.0` for the migration; do not upgrade majors mid-flight.

Both `@tldraw/store` and `@tldraw/tlschema` declare React peers (`@tldraw/store`: `react`; `@tldraw/tlschema`: `react` and `react-dom`; `^18.2.0 || ^19.2.1`). The server already resolves them; if pnpm strict peers complain when the server imports the store directly, add `react`/`react-dom` to the server package (MIT and Node-safe) rather than relaxing peer settings.

Add the MIT packages as **direct dependencies of each workspace that imports them** (`web/package.json`, `server/package.json`); do not rely on pnpm's transitive resolution. The server needs `@tldraw/store` for the new storage; the web needs `tlschema`, `store`, `state`, `state-react`, `utils` and `validate`.

### 4.2 Reuse — MIT third-party

| Library                                                                                     | Licence | Use                                                                          |
| ------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------- |
| TipTap 3 / ProseMirror (`@tiptap/core`, `@tiptap/react`, `@tiptap/starter-kit`, extensions) | MIT     | Render and edit `TLRichText` (TipTap JSON)                                   |
| Radix UI (`radix-ui`)                                                                       | MIT     | Menus, dropdowns, dialogs, tooltips, sliders                                 |
| `rbush`                                                                                     | MIT     | Viewport culling / spatial index                                             |
| `classnames`                                                                                | MIT     | UI class composition                                                         |
| `react-intl` (optional)                                                                     | MIT     | Only if we need tldraw-like number/date formatting; not required for English |
| IBM Plex / Shantell Sans                                                                    | OFL 1.1 | Self-hosted fonts, with notices                                              |

### 4.3 Replace — tldraw-licensed

| Package             | Why                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `tldraw`            | UI chrome, shape utils, tools, CSS, rich-text UI, assets/watermark                          |
| `@tldraw/editor`    | `Editor`, camera, `ShapeUtil`, geometry, bindings, text manager, history, clipboard, export |
| `@tldraw/sync`      | WebSocket client/store sync                                                                 |
| `@tldraw/sync-core` | Room, SQLite storage, protocol                                                              |
| `@tldraw/driver`    | Not used by the product; remove with the rest                                               |

**Rule:** no `tldraw` source, CSS, SVG icons, translation JSON, font files renamed by tldraw, or other assets are copied into the new code. The reference is run only to observe behaviour and measure computed styles; the implementation is original. See §10.

---

## 5. Target architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["UI chrome\n(toolbar, menus, style panel)"] --> Editor["Editor core\n(camera, selection, tools, history)"]
    Editor --> Store["Store (MIT)\nrecords + diffs"]
    Editor --> Renderer["DOM/SVG renderer\n(shapes, selection, overlays)"]
    Renderer --> Rich["TipTap rich text\n(display + edit)"]
    Store --> SyncC["Sync client"]
  end
  subgraph Server
    MCP["MCP tools\n(shapes.ts, mcp.ts)"] --> Room["Room + storage\n(own implementation)"]
    Room --> DB[("canvas.db\nsame format")]
    Room <--> SyncS["WebSocket protocol"]
  end
  SyncC <-->|"snapshot + diffs + clock"| SyncS
```

### 5.1 Modules

```
web/src/engine/
  model/        schema, store wrapper, pages, assets, records, session
  editor/       Editor, camera, selection, history, side effects, clipboard
  shapes/       ShapeUtil base, geometries, per-shape renderers, bindings, arrows
  tools/        StateNode base, select/hand/draw/eraser/arrow/text/note/asset/geo/line/highlight/frame/mark
  text/         TipTap setup, rich-text rendering, measurement, fonts
  geometry/     Box/Vec/Mat, hit testing, intersections, arrow routing, snapping
  sync/         WS client, snapshots, diffs, reconnect, assets
  ui/           chrome, menus, dialogs, style panel, toolbar, zoom, help, toasts, cursors
  parity/       dev-only hooks for deterministic fixtures (no production branch in the bundle)

server/src/storage/
  storage.ts    format-compatible SQLite storage (documents/objects/tombstones/metadata)
  room.ts       session count, transactions, clock, socket connect
  protocol.ts   WS message types and validation
server/src/room.ts   thin re-export of storage/room (keeps existing imports stable)

parity/
  fixtures/     seeded documents + UI states
  goldens/      reference screenshots (light/dark, viewports, states)
  specs/        measured tokens, geometry, icon list, cursor list
  tests/        Playwright visual + interaction suites
```

No new workspace package: the engine lives in `web/src/engine`, the storage in `server/src/storage`. Types come from `@tldraw/tlschema`; `mcp.ts` stays, `shapes.ts` changes one transaction-type import.

### 5.2 Key design decisions

1. **The document stays a tldraw-record document.** `Store` (MIT) + `tlschema` (MIT) own records, validation, snapshots, migrations and diffs. We write the undo stack, editor and renderer around them.
2. **The store is the single source of truth.** UI and canvas subscribe through `@tldraw/state` selectors; no duplicate React state for document data.
3. **Server-authoritative sync, no CRDT.** Single user, local tool. Client applies optimistically, server validates/applies/persists and broadcasts the diff; on divergence the client reloads the snapshot. Last write wins per record.
4. **The server keeps its API.** Implement `storage.transaction`, `txn.get/set/delete/values`, `txn.getChangesSince`, `txn.getClock`, `storage.getClock`, `room.getNumActiveSessions`, `room.handleSocketConnect`, `room.close` with the same semantics as the current sync-core calls, so `shapes.ts` changes only its `TLSyncStorageTransaction` import.
5. **Rendering is DOM + SVG.** Crisp text, native accessibility, easy overlays. Camera is a CSS transform on the page layer; shapes are memoized React components; culling via `rbush`. (This is also how tldraw renders, so visual parity is achievable.)
6. **Text is TipTap.** `TLRichText` is TipTap/ProseMirror JSON. Use TipTap for display (`generateHTML`) and editing (contentEditable overlay), with the same visible feature set (paragraphs, headings, lists, bold/italic/strike/code/highlight/link). Measure text through a hidden DOM measurer with the same fonts/sizes; cache per text/style/width.
7. **Geometry is ours.** `Box`, `Vec`, `Mat`, hit testing, intersections, arrow routing and snapping are reimplemented. `@tldraw/utils` has index keys but not the editor geometry, so no shortcuts there.
8. **Custom shapes keep working.** Implement a `ShapeUtil` base with the methods the custom code needs (`component`, `getGeometry`, `getDefaultProps`, `canEdit`, `isAspectRatioLocked`, `onResize`, `getIndicatorPath`). Port `MediaCardShapeUtil` and `MarkNoteShapeUtil` (the note util becomes ours, and the mark subclass overrides its component).
9. **Editor API compatibility layer.** Implement the subset of `Editor` methods the repo calls (§Appendix A) so `marks.ts`, `mediaCard.tsx`, `AgentBadges.tsx`, `pushContext.ts` and `MarkTool.ts` port with small import changes rather than rewrites.
10. **Feature freeze.** No behaviour changes during the migration. Bug fixes that also exist in the reference are allowed; visual or UX changes are not.

---

## 6. Visual parity system

"Exactly the same" needs a measurement system, not eyeballing. The system is built in Phase 0, while the current app is still runnable.

### 6.1 Reference lock

- Pin the reference to **tldraw 5.6.0** (the installed version) and a **pinned Playwright Chromium**.
- Run the reference from a **separate temporary data directory and port** (`cduet start --port 5859 --data-dir <tmp>`), never the user's running server. The reference is the built `web/dist` from the pre-migration commit (tag it `pre-engine`); freeze it and never rebuild it from the new engine.
- Capture and commit goldens **before** removing tldraw. The reference app must not be a runtime dependency of the new product; it exists only as images/specs and, if needed, a throwaway checkout.

### 6.2 Fixtures

A deterministic fixture scene plus UI states, seeded into a temp `canvas.db`:

- All shape types and styles: geo variants × colours × fills × dashes × sizes × fonts × aligns; notes in every colour; text at all fonts/sizes; arrows straight/arc/elbow × arrowheads × labels; draw/line/highlight; frame; image; video; media card; mark; region; agent reply; link arrow.
- Pages: one populated, one empty; page menu states.
- Marks: open, answered, answered with reply, region selection, free mark, Ask badge hover/focus/disabled.
- Selection: single, multi, rotated, resized, arrow with endpoints, frame child, group, locked, editing text/note/caption, marquee in progress.
- Menus: main menu, page menu, quick actions, style panel (for each shape type), context menu (canvas, shape, selection, mark), zoom menu, help menu, keyboard shortcuts dialog, export/dialog states.
- Toolbar: default, overflow open, tool locked, each tool active, cursor state.
- Theme: light, dark, system (light/dark resolved); grid on/off; zoom 25/50/78/100/200/400%; panned.
- Chat: closed/open, light/dark, locked/unlocked (the panel itself is unchanged; theme/layout is checked).

The fixture scene and state are stored as JSON + a Playwright driver script, so they are reproducible.

### 6.3 Capture determinism

- Same Chromium build, `deviceScaleFactor: 1`, fixed viewports (1700×900 — the reference screenshot, 1440×900, 1280×800), no browser chrome.
- `document.fonts.ready`; all images decoded; videos paused at `currentTime = 0`, controls hidden; no autoplay.
- Inject CSS disabling transitions/animations; hide the text caret; move the pointer to a neutral position; no hover state unless the fixture is a hover state.
- Freeze time (`page.clock`), no random IDs in view; the seed is fixed.
- Flags for consistent rasterisation: `--force-color-profile=srgb`, `--disable-lcd-text`, `--font-render-hinting=none`; same OS/DPI.
- Dedicated temp data dir and localStorage; no chat history or live agent output.
- First verify determinism by capturing the reference twice and diffing: reference-vs-reference must be 0 pixels (or the harness is fixed until it is).

### 6.4 Diff gates

For every fixture, compare the new screenshot to the reference:

| Fixture class                    | Pixel gate                          | Structure gate                                                 |
| -------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| Chrome / static shapes / menus   | ≤ 0.10% differing pixels (AA-aware) | SSIM ≥ 0.998; every measured rect within 0.5 px; colours exact |
| Text-heavy (notes, text, labels) | ≤ 0.25% differing pixels            | SSIM ≥ 0.995; line breaks and text boxes within 1 px           |
| Overlays / cursors / badges      | ≤ 0.15% differing pixels            | SSIM ≥ 0.995; no diff cluster > 2 px radius                    |

- Use `pixelmatch` + `ssim.js`; emit diff images and a JSON report.
- Mask unchanged dynamic regions: the chat panel body, the tldraw watermark region in reference goldens, video frames if any.
- Any diff above 0.02% is reviewed by a human; thresholds are calibrated in Phase 0 (reference-vs-reference, font-loading test) and recorded in `PARITY_SPEC.md`.
- Pixel gates are necessary but not sufficient: add **computed-style assertions** for key elements (toolbar, style panel, note, geo, selection handles, menu) and **DOM geometry assertions**. A pixel diff can hide a wrong DOM structure that breaks at another zoom.

### 6.5 Visual spec extraction

A dev-only script runs in the reference app and records, for every visible UI element and shape style:

- computed colors, backgrounds, borders, radii, shadows, opacity, font family/weight/size/line-height/letter-spacing, padding, gaps, z-index, transitions;
- bounding rects at the fixed viewports;
- SVG attributes for shape strokes/fills/dash patterns/arrowheads;
- icon names and screenshots at 2x; cursor images;
- animation durations/easings for zoom, selection, menus.

Output: `parity/spec/reference-styles.json` + a human-readable `PARITY_SPEC.md`. This is **measurement**, not copying: the new CSS/SVGs are written from the spec. Never import or paste tldraw's CSS/SVG/JS.

### 6.6 Icon, font and cursor parity

- **Fonts:** self-host upstream IBM Plex (Sans/Serif/Mono) and Shantell Sans; include OFL notices. Verify the exact weights and metrics against the reference. If a subset is needed, create our own OFL-compliant subset with a new name.
- **Icons:** redraw every icon used by the UI (toolbar, menus, arrows, selection handles, zoom/help, cursors) on a consistent grid, from the 2x screenshots. No tldraw sprite extraction. Track provenance in `LICENSES.md`.
- **Cursors:** recreate the cursor images (rotate/resize/zoom/text/hand/cross) as our own SVG/CSS cursors; compare screenshot states.
- **UI text:** write our own English labels. Functional labels ("Select", "Hand", "Draw", "Preferences") are fine; do not copy tldraw's translation catalogs or long help text.

### 6.7 Parity exceptions file

`PARITY_EXCEPTIONS.md` lists every intentional difference with a screenshot and sign-off. Initial entries:

- tldraw watermark / "Get a license for production" removed.
- tldraw logo/name absent; product branding unchanged.
- Non-English languages not provided (English UI only).
- Cross-browser/mobile parity deferred to P1.

---

## 7. Data and sync compatibility

### 7.1 Storage

Implement `server/src/storage/storage.ts` against the existing SQLite format:

- `documents(id, state, lastChangedClock)` — `state` is UTF-8 JSON; validate with the tlschema.
- `objects(id, state, lastChangedClock)` — the object-store lane; empty in this app. Read it; fail loudly if non-empty, or implement it fully (decide in Phase 0).
- `tombstones(id, clock)` — deleted record ids.
- `metadata(migrationVersion, documentClock, tombstoneHistoryStartsAtClock, schema)` — read it, update the clock atomically, and **migrate the schema on open**: compare `metadata.schema` with `schema.serialize()`, run `schema.migrateStorage(txn)` when it is older, then write the current schema. The sampled DB has 121 `media-card` records but no `media-card` sequence in `metadata.schema`, so preserving it blindly is not enough. For `migrationVersion` < 3, run the documented storage migrations or refuse with a backup and a clear error; never silently rewrite.
- Transactions: a write batch updates documents/objects, tombstones and `documentClock` in one SQLite transaction. There is no separate change-log table; `lastChangedClock` + tombstones are the change feed.
- `getChangesSince(clock)` returns `undefined` when `clock === documentClock`; otherwise `{ diff: { puts: Record<string, R | [before, after]>, deletes: string[] }, wipeAll }`. If `clock < tombstoneHistoryStartsAtClock`, return `wipeAll: true` with every record in `puts`. If `clock > documentClock`, treat it as stale and return a full `wipeAll` diff (the reference sync storage does the same).
- Scan **both** `documents` and `objects` when building the diff; `txn.values()` yields both lanes. In this app the object lane is empty, but the code must not silently lose a non-empty one.
- New data dir: create the same tables and write a compatible metadata row (`migrationVersion: 3`, `documentClock: 0`, `tombstoneHistoryStartsAtClock: 0`, `schema` from `schema.serialize()`), so the old server can read a DB created by the new one.
- Keep an in-memory record map for fast reads; hydrate on startup; write-through on transactions. For a local single-user canvas, this is enough.
- On startup, if the DB is from a newer/unknown schema version, refuse to write and show a clear error; never silently drop records.
- First run of the new server: copy `canvas.db` to `canvas.db.bak-<timestamp>` before opening for write. Rollback is copying it back.

### 7.2 Room API compatibility

`server/src/shapes.ts` changes only one import: `TLSyncStorageTransaction` now comes from `server/src/storage`. Everything else compiles and runs unchanged. Provide the used transaction surface:

```ts
type Txn = {
  get(id): R | undefined
  set(id, record): void
  delete(id): void
  values(): Iterable<R>
  keys(): Iterable<string>
  entries(): Iterable<[string, R]>
  getSchema(): SerializedSchema
  setSchema(schema: SerializedSchema): void
  getClock(): number
  getChangesSince(clock):
    | { diff: { puts: Record<string, R | [before, after]>, deletes: string[] }, wipeAll: boolean }
    | undefined
}
room.storage.transaction(fn) -> { documentClock: number, didChange: boolean, result: T, changes?: ... }
room.storage.getClock()
room.getNumActiveSessions()
room.handleSocketConnect({ sessionId, socket })
room.close()
```

Transactions are synchronous (a promise return is an error). `shapes.ts` uses only the `get/set/delete/values/getClock/getChangesSince` subset, but the real transaction also needs `keys`, `entries`, `getSchema` and `setSchema` for `schema.migrateStorage(txn)`. Match the current return shapes exactly (`Object.keys(result.diff.puts)`, `result.diff.deletes`, `result.wipeAll`) so `changesSince()` and every MCP tool keep working.

### 7.3 Protocol

Own WebSocket protocol on `/connect`, server-authoritative, one document:

```text
client -> server  { type: 'connect', sessionId }
server -> client  { type: 'snapshot', snapshot: StoreSnapshot, clock }
client -> server  { type: 'diff', diff: TLSyncForwardDiff, clientId }
server -> all     { type: 'diff', diff: TLSyncForwardDiff, clock, clientId }
server -> client  { type: 'ack', clock }
server -> client  { type: 'error', message }
```

- Wire diffs use `TLSyncForwardDiff` (`puts`/`deletes`), the storage's native shape. The client converts local `RecordsDiff` to it and converts incoming forward diffs back to `RecordsDiff` for `store.applyDiff` (removed records come from the client store).
- Server: validate record ids/props against the schema, `txn.set`/`txn.delete` inside one transaction, bump the clock, persist, broadcast. Client: apply remote diffs inside `store.mergeRemoteChanges(() => store.applyDiff(diff))` so listeners see `source: 'remote'` and remote changes never enter local history.
- The sender applies optimistically, tags the message with `clientId`, ignores its own broadcast, and reconciles from the ack/snapshot on mismatch.
- Local changes are captured from the store history (`addHistoryInterceptor` / `listen` with `source: 'user'`) and coalesced per animation frame; they are converted to `TLSyncForwardDiff` before sending.
- `sessionId` is required (same as today) and counts toward `getNumActiveSessions`; handle disconnect/cleanup.
- Reconnect: always request a snapshot; no incremental replay required for a local tool.
- Presence is not needed: the app does not show collaborator cursors; selection/viewport go through `/api/context` as today.
- Backpressure: coalesce diffs per animation frame client-side; cap message size; log and drop invalid messages.

### 7.4 Undo/history

- Local undo stack records `RecordsDiff` from the store history (`store.addHistoryInterceptor` is synchronous; `store.listen` with `source: 'user'` and scope `document` also works).
- `markHistoryStoppingPoint(name)` closes the current group; pointer gestures group into one entry; remote diffs never enter local history.
- Reuse `reverseRecordsDiff` / `squashRecordDiffs` from the MIT store helpers; the sync layer converts the resulting `RecordsDiff` to `TLSyncForwardDiff` for the wire.
- Selection/editing state is restored best-effort with the snapshot; the reference behaviour is captured in fixtures.

### 7.5 Assets

- Keep the existing `PUT /uploads/<id>` flow and `TLAsset` records.
- The new client resolves `asset.props.src`; image/video elements render exactly as today.
- Media-card conversion (`convertUserMediaToCards`) stays on store side effects (`registerAfterCreateHandler('shape')`, `registerAfterChangeHandler('asset')`), which the MIT store provides; the engine's `editor.sideEffects` proxies the store's.

### 7.6 Session/UI state

- The old `duet-canvas:session` snapshot (and its `canvas-idea:session` predecessor) is tldraw-specific. Do not try to preserve its internals.
- Store our own session under a new key: current page, camera, grid, tool lock and per-page selection. Theme is a user preference in tldraw's `TLDRAW_USER_DATA_v3` localStorage today; migrate it to our own preference key (session may cache it for first paint).
- On first load, read the old session key (either name) only to recover `currentPageId`, per-page camera/selection, grid and tool lock if the shape is recognisable; read `TLDRAW_USER_DATA_v3` for the theme/color scheme. Otherwise reset to a sensible default. Document the behaviour; session state is not document data.
- `pushContextToServer` keeps posting selection/viewport/page to `/api/context`.
- The custom CSS currently uses four tldraw tokens (`--tl-color-text`, `--tl-color-panel`, `--tl-color-low-border`, `--tl-color-background`). Introduce our own `--dc-*` tokens with the measured values and update those rules. If an alias is needed during the transition, map the old names to our `--dc-*` values; do not import tldraw's token sheet.

### 7.7 MCP

- No tool signature or output changes. `get_changes` semantics stay: clock, `reloadAll`, changed shapes, deleted ids.
- Existing tests (`server/src/*.test.ts`, `server/scripts/agents-e2e.ts`) are the contract; run them against the new storage before any UI work.
- Clock values may differ from the reference because storage internals differ; tests normalize clocks, record ids and ordering where needed. The **shape JSON** must match.

---

## 8. Work breakdown

Estimates are person-weeks for one experienced engineer who knows the codebase; ranges are estimates, not commitments. Phases 2/3 and 4/5 can overlap with a second dev once the interfaces are stable.

| Phase                         | Deliverable                                                                                                            |     Estimate |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -----------: |
| 0. Reference, spec and spikes | Golden harness, fixtures, measured spec, clean-room rules, go/no-go spikes                                             |       2–3 wk |
| 1. Headless core              | Store wrapper, schema, camera math, pages, history, side effects, selection model, tool base                           |       2–3 wk |
| 2. Sync and storage           | SQLite format-compatible storage, room, WS protocol, assets, clock, MCP compatibility                                  |       2–3 wk |
| 3. Static renderer            | Geometry, ShapeUtil, all existing shapes, rich-text display, camera, culling, static parity                            |       3–4 wk |
| 4. Interaction core           | Select/hand, hit testing, marquee, transform/resize/rotate, snapping, text editing, undo, keyboard, context menu       |       4–5 wk |
| 5. Arrows and bindings        | Straight/arc/elbow geometry, bindings, handles, arrowheads, labels, selection, creation                                |       3–4 wk |
| 6. Full tool and shape set    | Draw/eraser, line, highlight, laser, frame, extra geo styles, style application, rich-text commands                    |       3–4 wk |
| 7. UI chrome                  | Toolbar/overflow/tool lock, style panel, menus/dialogs, zoom/help, quick actions, pages, toasts, responsive, dark mode |       4–5 wk |
| 8. Duet custom features       | Marks, Ask badge, regions, replies, media cards, badges, pill, chat/theme integration, context push, session           |         2 wk |
| 9. Parity audit and cutover   | Full visual/interaction/perf/a11y runs, fixes, data round-trip, dependency removal, docs                               |         3 wk |
| **Total (solo)**              |                                                                                                                        | **28–36 wk** |
| **With 2–3 devs**             | Parallel tracks after Phase 1                                                                                          | **14–20 wk** |

> If that is too much, the honest alternative is to keep tldraw and buy a licence; the plan exists because the decision is to own the engine. The decision gate after Phase 0 can still change the answer.

### Phase 0 — Reference, spec and spikes

**Deliverables**

- `parity/` harness: fixtures, seed script, Playwright config, goldens, diff report.
- `PARITY_SPEC.md`: tokens, geometry, typography, icon list, cursor list, animation timings, menu tree.
- `PARITY_MATRIX.md`: the states in §6.2, each with a golden and an owner.
- `PARITY_EXCEPTIONS.md` draft.
- `LICENSES.md`: allowed/denied packages; font/icon provenance rules.
- Spikes (timeboxed):
  1. Render a geo, a note and a straight/arc arrow from real records with the new renderer; diff against reference.
  2. Mount a TipTap editor over a text shape; match caret/selection/line breaks at 100% and 200% zoom.
  3. Implement a minimal elbow route + binding anchors for the MCP's `route: 'elbow'` case; diff.
  4. Open the real DB with the new storage (including the schema migration path), write a record, reopen, and compare records and `metadata.schema`.
- Reachability audit: which tldraw features/menus/languages/exports are actually reachable from the current UI; add to scope or exceptions.

**Exit:** goldens are deterministic; spikes pass or the plan is revised; scope approved.

### Phase 1 — Headless core

**Deliverables**

- `engine/model`: schema, store wrapper (`new Store({ schema, props: {} })`), page/asset/session records, validation, migrations, record ids.
- `engine/editor`: camera, page state, selection, hover, editing, history/undo, side effects, transactions, `Editor` API subset.
- `engine/geometry`: `Box`, `Vec`, `Mat`, intersections, index ordering.
- `engine/tools`: `StateNode` base, tool manager, cursor plumbing.
- Unit tests for camera math, history, diffs, selection, schema round-trip.

**Exit:** pure-logic tests pass; no UI rendering required yet.

### Phase 2 — Sync and storage

**Deliverables**

- `server/src/storage`: format-compatible SQLite storage, transactions, clock, tombstones, `getChangesSince`, schema migration (`migrateStorage`), backup-on-open.
- `server/src/storage/room.ts`: sessions, socket handling, broadcast, close.
- `web/src/engine/sync`: client hook, snapshot load, optimistic diffs, ack/reconnect, assets.
- Remove `@tldraw/sync-core` from the server; `shapes.ts` changes only its `TLSyncStorageTransaction` import.
- Tests: real DB read/write, two-tab sync, restart/reconnect, clock, tombstones, MCP `get_changes`, asset upload.

**Exit:** server tests + `test:agents` pass with the new storage; two browsers stay in sync.

### Phase 3 — Static renderer

**Deliverables**

- Renderer layers: camera, page, shapes, overlays; z-order; culling.
- `ShapeUtil` base + geometries; **static renderers for every record type** (geo, note, text, arrow, image, video, draw, line, highlight, frame, media card, mark, region, reply). Creation/editing tools come later.
- Text display via TipTap `generateHTML`; self-hosted fonts; measurement cache.
- Static parity for the canvas fixtures (no chrome, no creation tools yet).

**Exit:** static fixture diff within gates; 1k-shape fixture renders and culls.

### Phase 4 — Interaction core

**Deliverables**

- Hit testing; select/hand; marquee; selection bounding box and handles; move; resize from all handles; rotation; aspect ratio; snapping/grid; alignment guides (if in reference).
- Text/note/geo-label/caption editing; note grow; editing caret/selection; IME basics.
- Undo/redo; keyboard shortcuts; delete/duplicate; copy/paste (internal JSON + image files); z-order; context menu.
- Interaction fixtures (selection, editing, rotated, multi-select) pass.

**Exit:** all core gestures produce the reference screenshots and model states.

### Phase 5 — Arrows and bindings

**Deliverables**

- Arrow geometry: straight, arc, elbow; arrowheads; labels; bend/endpoint handles.
- Bindings: anchors, exact/precise, snap, binding lifecycle, moving bound shapes, deleting targets, unbinding.
- Arrow tool creation/dragging; selection handles; MCP-created arrows parity.
- Arrow fixture matrix (kinds × arrowheads × bindings × rotations) passes.

**Exit:** arrows are indistinguishable in the fixture matrix; agent arrow scenarios pass.

### Phase 6 — Full tool and shape set

**Deliverables**

- Creation/editing tools for draw/eraser/smooth strokes, line, highlight, laser, frame (including child movement/clipping) and the extra geo styles (heart, x-box, check-box, arrow shapes, oval, rhombus, trapezoid, etc. — as reachable).
- Style panel application for every style; rich-text toolbar commands; image/video asset flows; export/print if reachable.
- Tool cursor states and tool lock.

**Exit:** every toolbar item works and matches; no dead UI.

### Phase 7 — UI chrome

**Deliverables**

- Exact chrome: main menu, page menu, quick actions, share panel (custom), style panel, toolbar + overflow, tool lock, actions menu, navigation/zoom, help, keyboard shortcuts, dialogs, toasts, focus mode if reachable.
- Layout/breakpoints at 1440/1280; dark/light/system; Radix-based menus/dialogs; original CSS and icons.
- Menu tree and labels match the reference English UI; non-English is an exception.

**Exit:** chrome fixture diff within gates; every menu item works or is an approved exception.

### Phase 8 — Duet custom features

**Deliverables**

- Port `marks.ts`, `MarkTool`, `MarkNoteShapeUtil`/Ask badge, region boxes/reply rules, media cards + user-media conversion, `AgentBadges`/pair outline, `OpenMarksPill`, chat toggle/theme bridge, `pushContextToServer`, session restore, `Clear answered marks`, mark actions/context menu items.
- Custom shape/UI fixtures: open mark, answered mark, reply, region, Ask badge states, spark badges, pill, chat open/closed.
- `convertUserMediaToCards` via store side effects.

**Exit:** the custom features match the reference and the agent e2e scenarios pass.

### Phase 9 — Parity audit and cutover

**Deliverables**

- Full visual matrix run in light/dark at all three viewports; fix every unexplained diff or file an approved exception.
- Interaction suite, MCP e2e, performance, a11y, data round-trip.
- Remove tldraw runtime deps/CSS/imports; update `package.json`, lockfile, README, screenshot, licence notes.
- Run the new server against a copy of the real `canvas.db`; then a manual smoke test.
- Tag the cutover commit; keep the backup and rollback instructions.

**Exit:** §1 definition of done.

---

## 9. Testing and CI

### Commands (add to `package.json`)

```sh
pnpm -r typecheck                 # existing gate
pnpm --filter web build           # required after web changes; the server serves web/dist
pnpm --filter server test         # existing server unit tests
pnpm --filter server test:agents  # existing agent e2e
pnpm test:engine                  # new: engine unit tests (Vitest)
pnpm test:visual                  # new: Playwright visual + interaction
pnpm test:visual:update           # update goldens (review the diff!)
pnpm check:licenses               # forbidden packages/imports
```

### Suites

- **Unit:** camera transforms, geometry/intersections, arrow routing, text measurement, history/diff, storage/clock, schema round-trip, mark rules.
- **Integration:** store + sync + storage in Node; two clients; reconnect; concurrent MCP writes; asset upload.
- **Visual:** the matrix in §6.2; pixel + geometry + computed-style gates.
- **Interaction:** Playwright gestures and model assertions; every tool; every menu; every custom feature.
- **MCP e2e:** the existing `test:agents`, plus `get_changes` across restart, multi-tab, page create, arrows, media cards.
- **Performance:** 1k/5k shape fixtures; pan/zoom frame time; initial render; editor open; memory.
- **Accessibility:** keyboard reachability, focus, labels; axe-core as a dev check (not a pixel gate).
- **Cross-browser/mobile:** P1 after cutover; not part of the pixel gate.

CI is optional for this local tool, but the commands must be runnable locally and in a future pipeline. Keep goldens in the repo; review them like code.

---

## 10. Licensing and clean-room rules

This is an engineering constraint, not legal advice; get counsel before commercial distribution if the visual similarity is a concern.

### Allowed

- MIT `@tldraw/*` packages listed in §4.1, with their licence files retained.
- MIT/Apache/ISC/OFL dependencies listed in §4.2 and standard libraries.
- Our existing code (MIT) in `web/src` and `server/src`.
- Upstream IBM Plex / Shantell Sans under OFL 1.1, with notices.

### Forbidden

- Importing `tldraw`, `@tldraw/editor`, `@tldraw/sync`, `@tldraw/sync-core`, `@tldraw/driver` in shipped code.
- Copying tldraw source, CSS, SVG icons, cursor images, translation JSON, documentation text, or renamed font assets into this repo.
- Using the tldraw name/logo/watermark in the product.
- Modifying/removing the MIT notices of the packages we keep.

### Clean-room protocol

- The reference app may be run and measured; screenshots and computed styles are the allowed evidence.
- Implementation is written from the measured spec, not from tldraw source. Do not paste tldraw files into the repo, do not copy CSS rules wholesale, do not extract the icon sprite.
- Icons are redrawn; UI strings are rewritten; CSS uses our own class names/tokens (`--dc-*`) and measured values. Do not copy tldraw's `--tl-*` token file; keeping a few token names for compatibility is not necessary and is avoided.
- Every font/icon/cursor has a provenance row: source, licence, date, hash.
- CI checks:
  - `check:licenses`: fail if a forbidden package appears in the production dependency graph.
  - `check:imports`: fail on `from 'tldraw'`, `from '@tldraw/editor'`, `from '@tldraw/sync'`, `from '@tldraw/sync-core'`, `from '@tldraw/driver'` in shipped code.
  - Manual review checklist in the PR template: "no copied tldraw source/CSS/icons/translations".

### Branding

The goal is visual continuity for existing users, not passing the app off as tldraw. Remove the watermark and all tldraw marks; keep the Duet Canvas name and the chat panel's branding. If the product is distributed commercially, the similarity of the UI is a business/legal decision; document it.

---

## 11. Risks and mitigations

| Risk                                                               | Likelihood | Impact   | Mitigation                                                                                                       |
| ------------------------------------------------------------------ | ---------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| Full parity is larger than estimated                               | High       | High     | Freeze scope; phase gates; spikes before commitment; cut a reduced "product surface" only with explicit approval |
| Arrow elbow routing/bindings never match                           | Medium     | High     | Dedicated spike + Phase 5; fixture matrix; budget 3–4 weeks; if it fails, revisit the decision gate              |
| Text/IME/line-break mismatch                                       | Medium     | High     | Same OFL fonts; TipTap; DOM measurer; fixtures at 100/200%; IME test matrix                                      |
| Selection/transform edge cases (rotation, nested frames, snapping) | High       | Medium   | Property-based geometry tests + interaction fixtures; port behaviour from reference, not assumptions             |
| Visual diff flakiness                                              | Medium     | Medium   | Deterministic harness; reference-vs-reference check; masks; manual review; per-fixture thresholds                |
| Performance regression                                             | Medium     | High     | Culling, memoisation, per-shape subscriptions; benchmark against reference from Phase 0                          |
| Data loss/corruption                                               | Low        | Critical | Backup on open; format-compatible storage; validate before write; round-trip tests; rollback                     |
| Licensing mistake                                                  | Medium     | High     | Allowed/denied lists; CI checks; provenance; clean-room review; legal review before commercial release           |
| Hidden tldraw features used by users                               | Medium     | Medium   | Reachability audit in Phase 0; parity exceptions; log real usage from the reference app                          |
| Maintenance burden after cutover                                   | High       | Medium   | Keep the engine modular; document algorithms; tests; resist feature creep                                        |
| Schedule slips silently                                            | Medium     | High     | Weekly parity report; phase exit criteria; no phase starts before the previous gate                              |

---

## 12. Rollout and cutover

1. **Develop in a separate checkout/branch** (use `ovnfs` per the repo workflow) so the current app stays runnable as the reference. Do not ship both engines in the main bundle.
2. **Feature-freeze main.** Only bug fixes that would also be fixed in the reference.
3. **Build behind a branch.** The new engine, storage and UI land together; the reference app is only a harness.
4. **Parity gate.** Run §1 and the full visual matrix. No cutover with unexplained diffs.
5. **Data safety.** Copy `canvas.db` to a timestamped backup; run the new server against the copy; verify every page/shape/asset; then the real one.
6. **Cutover.** Merge; remove `tldraw`/`@tldraw/sync`/`@tldraw/sync-core`; update README, screenshot, licence notes; keep the backup and the previous commit tag.
7. **Rollback.** Revert the merge, restore the DB backup; the storage format is shared, so the old server can read data written by the new one (verify with a fixture).
8. **Post-cutover.** Cross-browser, mobile, i18n, export improvements; performance tuning; retire the parity harness only after two stable releases.

---

## 13. Open decisions (defaults proposed)

| Decision                                    | Default                                    | Why                                                                |
| ------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Scope of UI parity                          | **Full default toolbar/menus**             | "Exactly the same" includes the tools and chrome users can see     |
| Browser target                              | **Chromium desktop P0**; Firefox/WebKit P1 | Pixel parity needs one deterministic target first                  |
| Mobile/tablet                               | P1 after cutover                           | The product is desktop-first today                                 |
| Language/i18n                               | English only; add to exceptions            | Full translations are a separate project                           |
| Export/bookmark/embed                       | Include only if reachable in Phase 0 audit | Avoid dead UI, avoid scope creep                                   |
| Icons                                       | **Redraw original SVGs**                   | Clean-room; no tldraw sprite                                       |
| Goldens in repo                             | Yes                                        | Reviewable, deterministic; small PNGs                              |
| Reference app in the final repo             | No                                         | Avoid shipping tldraw; keep a throwaway checkout/branch            |
| Cutover style                               | Branch + parity gate, then merge           | Safer than a runtime feature flag with two engines                 |
| Keep `@tldraw/*` dev dependency for goldens | No                                         | Goldens are committed images; the reference is a separate checkout |
| Engine location                             | `web/src/engine` + `server/src/storage`    | Lazy: no new workspace package                                     |
| Tests                                       | Vitest + Playwright (dev-only)             | Standard for Vite/React; no production cost                        |

---

## Appendix A — Editor API compatibility surface

The following tldraw APIs are used by the repo and need compatible implementations (method names can stay; types come from `@tldraw/tlschema` where possible):

**Editor / model**

`getShape`, `getShapePageBounds`, `getCurrentPageShapes`, `getCurrentPageRenderingShapesSorted`, `getShapeAtPoint`, `getSelectedShapeIds`, `getSelectedShapes`, `getOnlySelectedShapeId`, `getHoveredShapeId`, `getEditingShapeId`, `setEditingShape`, `select`, `setCurrentTool`, `setCursor`, `getViewportPageBounds`, `pageToViewport`, `getZoomLevel`, `zoomToSelection`, `zoomToSelectionIfOffscreen`, `centerOnPoint`, `getPage`, `getPages`, `getCurrentPageId`, `setCurrentPage`, `createShape`, `updateShape`, `deleteShape`, `deleteShapes`, `createBindings`, `getBindingsFromShape`, `getSortedChildIdsForParent`, `sendToBack`, `run`, `markHistoryStoppingPoint`, `getAsset`, `sideEffects`, `store`, `user.getIsDarkMode`, `inputs.getCurrentPagePoint`.

**UI / React / helpers**

`useEditor`, `useValue`, `react`, `stopEventPropagation`, `HTMLContainer`, `Rectangle2d`, `ShapeUtil`, `StateNode`, `T`, `resizeBox`, `Box`, `createShapeId`, `createBindingId`, `toRichText` (the last three from `@tldraw/tlschema`).

**UI primitives to replace**

`DefaultToolbar`, `DefaultToolbarContent`, `TldrawUiMenuToolItem`, `DefaultContextMenu`, `DefaultContextMenuContent`, `TldrawUiMenuGroup`, `TldrawUiMenuItem`, `TLUiOverrides`, `TLComponents`, `TLUiContextMenuProps`, `TLAssetStore`, `getSnapshot`, `loadSnapshot`, `NoteShapeUtil`.

The porting rule: keep the custom logic, change imports and the small UI primitive layer. If a method is only needed by the custom code, implement it in the compatibility layer rather than reshaping the app.

## Appendix B — Shape/tool inventory to cover

**Records/shapes:** arrow, bookmark (if reachable), draw, embed (if reachable), frame, geo (all `GeoShapeGeoStyle` values reachable from the toolbar/style panel), group (group/ungroup actions), highlight, image, line, note, text, video, `media-card`, marks (note + meta), region (geo + meta), agent reply (text + meta), link arrow (arrow + meta).

**Tools:** select, hand, draw, eraser, laser, zoom, arrow, text, note, asset, geo (rectangle, ellipse, triangle, diamond, hexagon, oval, rhombus, star, cloud, heart, x-box, check-box, arrow-left/up/down/right, and any other toolbar geo), line, highlight, frame, mark.

**Chrome:** main menu, page menu, quick actions (undo/redo/delete/duplicate), helper buttons, share panel (custom), style panel (color, opacity, fill, dash, size, font, text align, label align, geo, arrow kind, arrowheads, spline), toolbar + overflow + tool lock, actions menu/mobile, navigation/zoom, minimap (if enabled), help menu, keyboard shortcuts dialog, edit link/embed dialogs (if reachable), toasts, cursors, rich-text toolbar, image/video toolbars, loading/offline indicators, focus mode.

Phase 0 records the exact reachable set; anything not reachable is an explicit exception, not a silent omission.

## Appendix C — Fixture matrix (minimum)

1. Empty canvas, light/dark, 1700×900 (the reference screenshot), 1440×900 and 1280×800.
2. Shape gallery: every shape × colour/fill/dash/size/font/align variants that the style panel exposes.
3. Notes: every colour, sizes, empty/full, editing, growY.
4. Text: every font/size/align, multi-line, rich-text marks, editing.
5. Geo: every geo type, label positions, resizing/rotation/flip.
6. Arrows: straight/arc/elbow × arrowheads × labels × bindings; selected; endpoint/bend dragging; bound to rotated shapes.
7. Draw/line/highlight/laser/frame states.
8. Images/videos/media cards: selected, editing caption, agent badge.
9. Marks: open/answered/reply/region/free; Ask badge default/hover/focus/disabled; pair outline.
10. Selection: single, multi, marquee, rotated, resized, arrow handles, frame child.
11. Menus/dialogs: every menu tree and style-panel variant; toolbar overflow; tool lock.
12. Pages: one/two pages, page menu, rename/delete.
13. Zoom levels: 25/50/78/100/200/400%, panned; grid on/off.
14. Chat: closed/open, light/dark, locked/unlocked (theme/layout only).

## Appendix D — File port map

| Current                    | New                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `web/src/App.tsx`          | `web/src/App.tsx` + `engine/Canvas.tsx` + `engine/ui` composition                          |
| `web/src/marks.ts`         | `web/src/engine/features/marks.ts` (same logic, new imports, own `Box`)                    |
| `web/src/markAssist.tsx`   | `engine/features/markAssist.tsx` + `engine/ui` menu primitives                             |
| `web/src/MarkTool.ts`      | `engine/tools/mark.ts`                                                                     |
| `web/src/mediaCard.tsx`    | `engine/shapes/mediaCard.tsx` (ShapeUtil port)                                             |
| `web/src/AgentBadges.tsx`  | `engine/overlays/AgentBadges.tsx`                                                          |
| `web/src/pushContext.ts`   | `engine/features/pushContext.ts`                                                           |
| `web/src/chat/*`           | unchanged; theme source updated                                                            |
| `server/src/room.ts`       | thin re-export of `server/src/storage/room.ts` (existing imports stay stable)              |
| `server/src/shapes.ts`     | one type import changed (`TLSyncStorageTransaction` from the new storage); logic unchanged |
| `server/src/mcp.ts`        | unchanged                                                                                  |
| `server/src/mediaCard.ts`  | unchanged; add a test comparing web/server prop schemas                                    |
| `server/src/layout.ts`     | unchanged                                                                                  |
| `tldraw/tldraw.css` import | removed; own `engine/ui/ui.css` + tokens                                                   |

## Appendix E — Research notes / evidence

- **Licences (verified in `node_modules` at 5.6.0):** `tlschema`, `store`, `state`, `state-react`, `utils`, `validate` → MIT; `editor`, `sync`, `sync-core`, `driver`, `tldraw` → tldraw licence.
- **tldraw licence:** development free; production requires a key; localhost/loopback/HTTP counts as development, but unlicensed state still renders the watermark; HTTPS non-loopback with `NODE_ENV=production` stops rendering after 5 seconds. (Read from the installed `LicenseManager`/`Watermark` code; docs: https://tldraw.dev/community/license, https://tldraw.dev/sdk-features/license-key.)
- **Fonts:** tldraw uses IBM Plex Sans/Serif/Mono + Shantell Sans; both OFL 1.1. (tldraw installation docs; IBM/plex and Shantell Sans upstream.)
- **Rich text:** `TLRichText` is a TipTap/ProseMirror document; tldraw uses TipTap 3 with StarterKit (blockquote/codeBlock/horizontalRule off, link autolink, trailingNode config), Highlight and Typography. (Installed `tldraw` package deps/source.)
- **Store:** `@tldraw/store` exposes `Store`, `applyDiff`, `mergeRemoteChanges`, `extractingChanges`, `RecordsDiff`, `reverseRecordsDiff`, `squashRecordDiffs`, `StoreSideEffects`, snapshots and migrations. (Installed package; the `Store` constructor requires `props`, hence `new Store({ schema, props: {} })`; `applyDiff` has no `source` option — wrap it in `mergeRemoteChanges`.)
- **Sync storage API:** verified `TLSyncStorageTransaction` extends `SynchronousStorage` (`get/set/delete/keys/entries/values/getSchema/setSchema`) and adds `getClock/getChangesSince`; the transaction result is `{ documentClock, didChange, result, changes? }`; `getChangesSince` returns `undefined` on no change or `{ diff: { puts, deletes }, wipeAll }`; `values()` and the change feed span the `documents` and `objects` lanes. `shapes.ts` uses only the narrowed subset, but `schema.migrateStorage(txn)` needs the full surface. (Installed `@tldraw/sync-core`.)
- **Current coupling:** `shapes.ts` imports `TLSyncStorageTransaction` from `@tldraw/sync-core` (one type import changes); `mcp.ts` and `index.ts` use the `room` value, which stays stable behind `server/src/room.ts` as a re-export.
- **DB format:** verified `documents` / `objects` / `tombstones` / `metadata` with UTF-8 JSON state and a monotonic `documentClock` from a live `canvas.db` (read-only inspection; the object lane is empty).
- **Scale:** @tldraw/editor ~41.8k source lines, tldraw ~62.2k, sync-core ~7.9k (source-map count; rough).
- **Reference UI:** `docs/screenshot.png` (current product, light, 1700×900) shows the default tldraw chrome + custom pill/chat + the unlicensed watermark. The watermark is excluded from parity.
- **Current custom surface:** the files and line counts in §3.2.

---

## Approval

- [ ] Scope (full toolbar/menus, desktop Chromium, English only) approved.
- [ ] Phase 0 goldens and spikes reviewed.
- [ ] Decision gate: build vs buy re-confirmed after the spikes.
- [ ] Cutover/rollback plan approved.
