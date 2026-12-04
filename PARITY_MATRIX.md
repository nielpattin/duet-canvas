# Parity matrix

Every row needs a reference golden and a new-engine golden at each listed
viewport/theme before it can be marked done. "Reachable" is decided in the
Phase 0 audit; unreachable UI is an explicit exception, not a silent omission.

| #   | Fixture                                                | Light       | Dark        | Notes                                |
| --- | ------------------------------------------------------ | ----------- | ----------- | ------------------------------------ |
| 1   | Empty canvas                                           | 3 viewports | 3 viewports | page menu, grid, zoom                |
| 2   | Seeded gallery                                         | 3 viewports | 3 viewports | geo, note, arrows, media, text, mark |
| 3   | Selection: single / multi / rotated / resized          | 1700        | 1700        | handles, bounding box                |
| 4   | Arrow matrix: straight / arc / elbow × heads × binding | 1700        | 1700        | labels and endpoints                 |
| 5   | Text/note editing: caret, selection, wrap, grow        | 1700 + 200% | 1700        | IME separately                       |
| 6   | Toolbar: default, overflow, tool lock, each tool       | 1700        | 1700        | active and hover                     |
| 7   | Style panel: each shape type                           | 1700        | 1700        | every style control                  |
| 8   | Menus: main, page, context, zoom, help                 | 1700        | 1700        | every reachable item                 |
| 9   | Pages: populated + empty; page menu                    | 3 viewports | 3 viewports | switch states                        |
| 10  | Marks: open, answered, reply, region, Ask hover/focus  | 1700        | 1700        | custom UI                            |
| 11  | Media cards: image, video, caption editing             | 1700        | 1700        | image/video controls                 |
| 12  | Chat: closed/open, locked/ready                        | 1700        | 1700        | panel body masked in pixel gate      |
| 13  | Zoom: 25/50/78/100/200/400%, panned                    | 1700        | 1700        | grid and strokes                     |
| 14  | Cursors and drag states                                | 1700        | 1700        | each tool                            |

## Interaction assertions

For each interaction fixture, assert the model state as well as the screenshot:
selected ids, shape bounds, camera, editing shape, page id, undo depth. The
reference's model state is read through its MCP/HTTP surface; the new engine's
through the same surface. Do not infer state from pixels alone.

## Status

Phase 0: reference goldens are being captured. New-engine goldens do not exist
until the corresponding renderer/tool lands. Nothing is marked done from a
reference-only capture.
