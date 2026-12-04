# Renderer spike

Phase 0, spike 1: can the new renderer consume real tldraw records and draw a
geo/note/arrow scene?

## Method

- Fixture: `web/src/engine/spike/fixture.json`, exported from the seeded
  `page:page` by `PARITY_UPDATE_SPIKE=1 bun run parity:seed`.
- Renderer: `web/src/engine/spike/Canvas.tsx`, plain SVG at camera `{0,0,1}`.
  It reads the records directly; it does not use tldraw.
- Page: `/engine-spike.html` at 1700×900.
- Comparison: crop `(60,60,760,510)` from the spike and the reference golden,
  then the best of ±3px x/y alignment. Pixels with a channel delta > 16 count
  as different.

## Result

```
best offset          0,0
pixels > 16 delta    22.2%
mean absolute error  8.9 / 255
max delta            254
pixels > 32 delta    5.6%
```

This is a **spike**, not a parity pass. The static-shape gate is 0.10% differing
pixels; the renderer is structurally correct but not yet styled to the target.

## What matched

- Record coordinates, z-order and the page camera.
- Note geometry: the note is 200×200 at the seeded position; the fill colour
  and border are close.
- Geo geometry: rectangle, ellipse and diamond bounds; the straight arrow
  endpoints; the note text and labels.
- The OFL Shantell Sans face renders from the self-hosted package.

## Gaps found

1. **Semi fills are too strong.** The reference's semi fill is nearly white at
   these colours; the spike's 6% tint covers the whole interior and accounts for
   most of the diff area. The exact fill token/pattern must come from the
   measured styles, not a guessed opacity.
2. **Text metrics.** Labels are legible but ghosted against the reference:
   weight, optical size, baseline and padding differ. The reference uses
   tldraw's label layout, not a centred SVG `<text>`.
3. **Grid.** Dot phase, radius and colour are close but not exact; the diff
   shows the full grid. A CSS background is not sufficient if the camera moves.
4. **Arrow styling.** Stroke colour/width, dash pattern, arrowhead shape and
   label halo differ. The elbow path is a static L, not tldraw's binding-aware
   route; that is spike 3's job, not this one.
5. **Note treatment.** The reference note has a paper shadow/border treatment
   that the spike approximates.

## Verdict

The approach works: real records become a correct scene without the tldraw
renderer. The remaining work is a measured style/layout pass, not an architecture
blocker. Spike 3 must settle the elbow/binding geometry; spike 2 must settle
text/IME. The static renderer phase can then build from `Canvas.tsx`.

Evidence: `parity/spikes/render-spike.png`, `parity/spikes/render-diff.png`.
