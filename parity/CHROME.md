# Chrome checkpoint

Reference: `goldens/gallery-light-1700x900.png`, captured from the tldraw app.
Engine: `spikes/engine-chrome.png`, captured from `/engine.html` with the same
fixture, at 1700×900.

## Mounted

- Top-left: menu, page picker, undo/redo, delete, duplicate.
- Top-right: item/open-mark pill, Agent chat button, more menu.
- Bottom: tool bar with select, hand, draw, eraser, arrow, line, highlight,
  frame and laser; active-tool state; tool lock.
- Bottom-left: zoom out/reset/zoom in.
- Right dock: colour, fill, dash and size style panel.
- Menu: new page, light/dark/system, tool lock, export JSON, keyboard shortcuts.
- Help dialog and export toast.

## Known differences

- Dark mode currently changes the canvas paper/grid only; shape label palettes
  and the chrome surfaces stay light.
- Agent chat opens no panel yet; marks/inbox UI still comes from the old app.
- Icons are simplified SVGs; page menu is a native select rather than the
  reference popover.
- The reference's licence banner is intentionally absent.
- Chrome layout has not been pixel-diffed; the canvas regression crop excludes
  it.

## Evidence

- `parity/spikes/engine-chrome.png`
- `parity/goldens/gallery-light-1700x900.png`
