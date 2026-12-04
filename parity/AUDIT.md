# Parity audit

Run on 2026-11-27 after the engine cutover. This is a checkpoint, not a sign-off.

| Check                         | Command                                                       | Result                                                       |
| ----------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| Types                         | `bun run typecheck`                                           | pass (server, web)                                           |
| Engine tests                  | `bun run test:engine`                                         | pass                                                         |
| Server tests                  | `bun run --cwd server test`                                   | 13/13                                                        |
| Render/interaction regression | `bun run test:render`                                         | 8/8; canvas crop mean 2.08, over-16 2.75%, over-32 1.80%     |
| Full-page light               | 1700×900 fixture vs golden                                    | mean 2.49, over-16 2.36%, over-32 1.59% (watermark included) |
| Full-page dark                | 1700×900 fixture vs golden                                    | mean 2.75, over-16 2.63%, over-32 1.85% (watermark included) |
| Production build              | `bun run build`                                               | pass                                                         |
| Cutover smoke                 | `/` from the built server on 5859                             | engine canvas, chrome and chat toggle mount                  |
| Storage round-trip            | `node server/scripts/storage-spike.ts .parity/data/canvas.db` | PASS                                                         |
| Load smoke                    | built `/`, navigation + paint timings                         | DOMContentLoaded 86 ms, FCP 132 ms                           |
| A11y smoke                    | built `/`, names/alt scan                                     | 0 unnamed buttons, 0 images without alt                      |

## Not yet signed off

- The full-page comparison now measures chrome, but the strict 0.10% gate is
  still unmet: icons, panel details and hand-drawn stroke jitter differ.
- Elbow routing still differs where the reference chooses a non-midpoint route.
- The old mark-assistant extras (clear answered marks, automatic region refit on
  every edit path) are only partly ported.
- `bun run test:visual` still needs the old reference app; the clone's server speaks
  the new protocol.
- No formal Lighthouse/axe run has been recorded; the smoke scan only checks accessible names and `alt`.
- The strict `PARITY_SPEC.md` gate is not signed off; this audit records the
  measured checkpoint only.
