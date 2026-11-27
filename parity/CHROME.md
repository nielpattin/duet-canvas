# Chrome checkpoint

Reference: `goldens/gallery-light-1700x900.png`, captured from the tldraw app.
Engine: `spikes/engine-chrome.png`, captured from `/engine.html` with the same
fixture, at 1700×900.

## Mounted

- Top-left: menu, page picker, undo/redo, delete, duplicate.
- Top-right: item/open-mark pill, Agent chat button, more menu.
- Bottom: reference-width tool bar with select, hand, draw, eraser, arrow,
  text, note, image and an overflow for line, highlight, frame, laser and geo
  shapes; active-tool state; tool lock.
- Bottom-left: zoom out/reset/zoom in.
- Right dock: reference-sized colour, opacity, fill, dash and size style panel,
  visible with or without a selection.
- Menu: new page, light/dark/system, tool lock, export JSON, keyboard shortcuts.
- Help dialog and export toast.

## Known differences

- Dark mode covers the canvas, labels, fills, notes, toolbar, panels and chat
  surfaces; exact icon art still differs.
- Icons are simplified SVGs; page menu is a native select rather than the
  reference popover.
- Hand-drawn stroke jitter is not reproduced, so outlines and arrows differ.
- The reference's licence banner is intentionally absent.
- Full-page light/dark comparisons are recorded in `AUDIT.md`; the strict
  0.10% gate is not met.

## Evidence

- `parity/spikes/engine-chrome.png`
- `parity/goldens/gallery-light-1700x900.png`
