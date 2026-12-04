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

## tldraw

Read the tldraw docs (https://tldraw.dev) before building UI on the canvas. Controls that belong to a shape go inside that shape's `ShapeUtil.component` (`pointerEvents: 'all'` + `onPointerDown={stopEventPropagation}`, as in https://tldraw.dev/examples/interactive-shape). Never put them in a floating overlay. Marks are tldraw `note` shapes, drawn by `MarkNoteShapeUtil` in `web/src/markAssist.tsx`.
