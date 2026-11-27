# Data round-trip and rollback

Command:

```sh
node server/scripts/storage-spike.ts .parity/data/canvas.db
```

Result (2026-11-27):

```text
read 35 documents / 0 tombstones
schema migrated to the current media-card schema
wrote page:storage-spike at clock 31
new storage sees its tombstone and the final clock
PASS
```

The spike copies the live database, opens it with `SQLiteSyncStorage`, runs the
media-card schema migration, writes a page, closes, reopens, deletes the page and
checks the tombstone and clock. The live database is never opened for write.

Rollback evidence: the tldraw reference app was started on a copy of
`.parity/ref-data` (the seeded database) and rendered the same page/records,
including bound arrows (`parity/ref-arrows.png`). The old app and the new room
read the same `documents`/`tombstones`/`metadata` tables; the object lane stays
empty.
