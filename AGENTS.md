# Agent instructions

## Toolchain

Dependencies and scripts run through bun (`bun install`, `bun run <script>`); formatting, linting, type checks, the dev server and the build run through Vite+ (`vp`).

## After every change

Run `bun run typecheck`. After changing anything under `web/`, also rebuild it: the server serves the built `web/dist`, and `cduet start` only builds it when it is missing.

```sh
bun run build
```

`vp check --fix` formats, lints and type checks in one pass. The pre-commit hook runs `vp staged`, which applies it to staged files.

Never stop or restart the server: the user runs it. If a change needs a restart (`server/` or `bin/`), say so instead.

## Canvas engine

The canvas UI is in-house, so read the tldraw docs only for the data layer (`@tldraw/tlschema`, `store`, `state`). Do not import `tldraw`, `@tldraw/editor`, `@tldraw/sync`, `@tldraw/sync-core` or `@tldraw/driver`, and do not copy tldraw UI (see `LICENSES.md`).

- Shape renderers are `ShapeUtil` subclasses in `web/src/engine/render/shapeUtils.tsx` (`getBounds`, `renderSvg`, `renderHtml`; there is no `component`).
- Canvas interaction lives in `web/src/engine/interaction/` (text and caption editing in `TextEditorOverlay.tsx`), chrome in `web/src/engine/ui/EngineChrome.tsx`, and the selection/badge overlay in `web/src/engine/render/EngineCanvas.tsx`.
- Marks are a `note` shape plus a dashed `geo` region and a bound arrow, created by `createMarkRecords` in `web/src/engine/interaction/marks.ts`; there is no `MarkNoteShapeUtil` or `markAssist.tsx` anymore.
