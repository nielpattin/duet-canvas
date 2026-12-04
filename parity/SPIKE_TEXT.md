# Spike 2 — text display and editing

Status: **feasibility passed.** The reference uses plain HTML/CSS for display and
a TipTap 3 ProseMirror `contenteditable` for editing. The stored ProseMirror JSON
is the same shape TipTap consumes, so no document conversion is needed.

## How this was measured

The reference app was read through the parity server, not the tldraw source:

```sh
node bin/cduet.mjs start --port 5859 --data-dir .parity/data
bun run parity:text > parity/spikes/text-proof.json
```

Evidence: `parity/spikes/text-proof.json`.

## Display

| Surface                 | Note                               | Text shape                 |
| ----------------------- | ---------------------------------- | -------------------------- |
| Box                     | `200 x 200` HTML container         | `360 x 105` HTML container |
| Wrapper padding         | `16px`                             | `16px`                     |
| Font family             | `tldraw_draw, sans-serif`          | `tldraw_sans, sans-serif`  |
| Font size / line height | `22px / 30px`                      | `18px / 24px`              |
| Alignment               | center                             | start                      |
| Color                   | `rgb(0, 0, 0)`                     | `rgb(29, 29, 29)`          |
| White space             | `pre-wrap`                         | `pre-wrap`                 |
| Structure               | `.tl-rich-text > p`                | `.tl-rich-text > p`        |
| Note paper              | `#fed49a`, inset/outer box shadows | —                          |

Notes have **no `w`/`h` props**; 200x200 is renderer geometry. Text shapes carry
their measured box; the renderer must preserve it.

## Editing

Both surfaces enter the same TipTap 3 overlay:

```html
<div class="tl-text-input">
  <div class="tl-rich-text">
    <div contenteditable="true" class="tiptap ProseMirror ProseMirror-focused" dir="auto">
      <p dir="auto">…</p>
    </div>
  </div>
</div>
```

- The editor content has the same font, size and line-height as the display.
- The text overlay width is the shape width minus the 32 px wrapper padding
  (`328` for the 360 px text shape).
- The note editor sizes to its content (`75.09 x 30` for “A note”).
- The editor has no visible border or extra padding; it is positioned at the
  shape’s label content box.
- The stored `richText` value is already a ProseMirror doc; TipTap can load it
  directly.

## Engine decision

- Display: HTML `.tl-text` wrapper with the measured styles, not SVG `<text>`.
  This is what the spike renderer currently gets wrong.
- Editing: direct `@tiptap/core` + `@tiptap/react` with the same paragraph and
  mark extensions; style the `.ProseMirror` element to match the table.
- Fonts: self-host IBM Plex Sans as `tldraw_sans` and Shantell Sans as
  `tldraw_draw` so the CSS names resolve identically.
- No blocker. Add the direct TipTap dependencies in Phase 3/4 instead of
  relying on tldraw’s transitive copy.
