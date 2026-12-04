# Licenses and provenance

Engineering constraints, not legal advice. Get counsel before commercial
distribution if the visual similarity is a concern.

## Kept

| Package               | Version | License | Use                                             |
| --------------------- | ------- | ------- | ----------------------------------------------- |
| `@tldraw/tlschema`    | 5.6.0   | MIT     | records, validators, ids, rich text             |
| `@tldraw/store`       | 5.6.0   | MIT     | Store, diffs, history, side effects, migrations |
| `@tldraw/state`       | 5.6.0   | MIT     | atoms, computed, transactions                   |
| `@tldraw/state-react` | 5.6.0   | MIT     | React bindings                                  |
| `@tldraw/utils`       | 5.6.0   | MIT     | fractional index, helpers                       |
| `@tldraw/validate`    | 5.6.0   | MIT     | `T` validators                                  |

MIT notices stay in the installed packages and in the distributed notices.
These packages are data-layer building blocks, not the tldraw editor or UI.

## Removed

`tldraw`, `@tldraw/editor`, `@tldraw/sync`, `@tldraw/sync-core` and `@tldraw/driver`
are tldraw-licensed. They are not in the production dependency graph after the
engine cutover; the reference checkout is only used to capture goldens.

## Fonts

| Font                   | Source                        | License     | Use                       |
| ---------------------- | ----------------------------- | ----------- | ------------------------- |
| IBM Plex Sans          | IBM / upstream                | SIL OFL 1.1 | UI                        |
| IBM Plex Serif         | IBM / upstream                | SIL OFL 1.1 | rich text where reachable |
| IBM Plex Mono          | IBM / upstream                | SIL OFL 1.1 | rich text where reachable |
| Shantell Sans Informal | Shantell Sans Project Authors | SIL OFL 1.1 | draw/notes                |

The informal instance is self-hosted at `web/public/fonts/ShantellSans-Informal-Regular.woff2`;
its OFL text is alongside it. Font assets are not tldraw runtime code.

## Icons and cursors

No tldraw sprite, SVG, cursor image or translation catalog enters this repo.
Each icon/cursor is redrawn from the measured reference and gets a row here:

| Asset                    | Source                     | License         | Date       | SHA-256 |
| ------------------------ | -------------------------- | --------------- | ---------- | ------- |
| Engine chrome/tool icons | drawn in-house, inline SVG | MIT (this repo) | 2026-11-27 | n/a     |
| Agent spark badge        | drawn in-house             | MIT (this repo) | 2026-11-27 | n/a     |

## Reference material

`docs/screenshot.png` and goldens in `parity/goldens/` are reference captures,
not shipped product assets. The reference app and its packages stay in a
separate checkout. Screenshots and computed styles are allowed evidence for a
clean-room implementation; source, CSS, sprites and translation files are not
copied.

## CI checks

- `check:licenses`: fail if a forbidden package is in the production graph.
- `check:imports`: fail on imports from the five removed packages in shipped code.
- PR checklist: no copied tldraw source/CSS/icons/translations.
