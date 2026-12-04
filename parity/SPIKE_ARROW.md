# Spike 3 — elbows and binding anchors

Status: **feasibility passed.** The reference paints bound terminals at the shape
edge, pulled back by a fixed gap when an arrowhead is present. Elbows are routed
orthogonal lines with rounded corners, not a straight mid-point dogleg.

## How this was measured

The reference app was seeded through the parity harness and its live DOM was
read, not the tldraw source:

```sh
node bin/cduet.mjs start --port 5859 --data-dir .parity/data
bun run parity:arrows > parity/spikes/arrow-dom.json
```

Evidence: `parity/spikes/arrow-dom.json`.

## Reference geometry

### Straight bound arrow

Source rectangle `(80,90,240,150)`, target ellipse `(420,90,240,150)`, both
bindings at normalized anchor `(0.5,0.5)`.

| Point           | Reference                             |
| --------------- | ------------------------------------- |
| source edge     | `(320, 165)`                          |
| target edge     | `(420, 165)`                          |
| painted tip     | `(406.5, 165)`                        |
| terminal gap    | `13.5` px                             |
| head base       | `x = 397.4067`, `y = 159.75 / 170.25` |
| head length     | `9.0933` px                           |
| head half-width | `5.25` px                             |

The line starts **at** the source edge because that terminal has
`arrowheadStart: none`. The target terminal has an arrowhead, so the line stops
`13.5` px short of the target. The head is an open chevron, not a filled
triangle. `draw` dash paints the line twice with a small jitter.

### Elbow bound arrow

Source rectangle `(80,330,240,150)`, target note `(420,330,200,200)`:

```text
M 320 405
L 362.7454 405.9192 Q 369.7454 405.9192 369.7454 412.1692
L 369.3815 422.8065 Q 369.3815 429.0565 376.3815 429.0565
L 406.5 430
```

- Corners are rounded with a ~7 px radius (`Q` control points).
- The target tip is again `13.5` px short of the note's left edge.
- The second subpath is the jittered `draw` copy.
- Binding anchors only identify the target; the route itself is independent of
  the normalized anchor beyond choosing the shape edge.

The outer rounded rectangle path in the same shape is the label/hit region, not
the arrow; it must not be used as terminal geometry.

## Decision

- Straight route + terminal gap + open chevron are implemented in
  `web/src/engine/geometry/arrow.ts`.
- Elbow routing needs an orthogonal router with rounded corners, sampled label
  placement and obstacle avoidance. The measured contract is clear; this is
  Phase 5 work, not a blocker.
- Re-capture this DOM when the seed or tldraw version changes; the offsets are
  visual constants, not record fields.

## Arc geometry measured from the reference

A curve arrow between the rectangle `(80,90,240,150)` and the ellipse
`(420,90,240,150)` with `bend: 68` paints this live DOM path:

```text
M 320 227.8757
C 360.5521 236.2759 402.567 234.3239 442.1655 222.1998
```

The route is a circle through the two shape centres and a middle point
`(370, 233)`: centre `(370, -13.5)`, radius `246.5`. The circle meets the
rectangle edge at `(320, 227.8757)` and the ellipse at `(454.94, 217.90)`;
the arrowhead tip is trimmed `13.5` px along the arc to
`(442.1655, 222.1998)`. `bend` is the signed offset of the middle point from
the chord midpoint, not a Bezier control offset. `parity/engine.spec.ts` and
`web/test/engine/arrow.test.ts` lock those numbers.

The engine fixture now includes a bound arc below the regression crop and a
query-only head/route matrix (`/engine.html?arrows=1`). Evidence:
`parity/spikes/engine-arc.png`, `parity/spikes/engine-arrows.png`.
