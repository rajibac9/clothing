# 0013: The walk runs on CSS scroll timelines; placeholder plates are inline SVG

- Status: Accepted
- Date: 2026-12-20
- Deciders: engineering (M3)

## Context
M3 has to run the whole B storyboard: a shutter that rises with scroll,
hard cuts between beats, stations that keep the 390×780 contract, a roof
plate push, the loop. Pages already used about 140 KB of the 150 KB pre-3D
JS budget, so a JS scroll engine (GSAP or our own rAF timeline) would have
taken most of the headroom. Reduced motion and no-JS must stay fully
shoppable (law 8). The plan also asked for `scripts/placeholder-plates.mjs`
to make flat token-colour plate images.

## Decision
- **Every beat is a pinned 100svh frame** held for `len` screens (from
  `stories/b-shutter/beats.js`). The next block overlaps the last screen of
  the one before and is **clipped** (`clip-path: inset(0 0 100% 0)`) until
  its top reaches the top of the screen, which gives a hard cut. Snap points
  fall on block starts, so beats land at the storyboard's positions
  (door 0.45, rail 1.65 / 2.85, …).
- **Progress comes from each block's own view timeline**
  (`view-timeline` + `animation-timeline`, `@property --p`). Moves such as
  the shutter `translateY` + clip, the roof push and the shutter fall are
  `calc()` on `--p`. Without JS, the same CSS runs.
- **Clip, not `visibility`:** clipped controls stay in the tab order and the
  accessibility tree, take no taps, and a frame unclips while it has focus.
  The cut starts 2 px early so a snap that lands exactly on the boundary
  never leaves a frame clipped (that flake was measured).
- **Fallback:** without scroll-driven animations, or on screens under 560 px
  tall, the blocks stack (the M2 layout with plates behind each section).
  The shutter rests where the clock says.
- **JS is one island (~0.8 KB gz, shipped together with the dock island at
  1.8 KB gz).** It feeds `engine/store.js`, announces each station
  politely, loads the next block's images eagerly, and sets
  `data-on` / `data-open` for the reduced-motion cross-fades (200 ms).
- **Placeholder plates are inline SVG drawn from manifest shapes in token
  colours** (`stories/b-shutter/plates.js` → `scenes/plates/Plate.jsx`),
  not images from a script. A store's own tokens recolour them, they cost
  no requests, and nothing is generated, so story/APPROVALS.md is not
  involved. `plate.src` swaps in the approved still at M4.

## Consequences
- Pre-3D JS stays at 139.7 KB gz on home, so headroom is kept for M5/M6.
- Firefox (scroll-driven animations not shipped as of this writing) gets the
  stacked layout. It is shoppable and lit by the clock, but has no rise and
  no cuts. Recheck at M6.
- The hard cut is a cut of the whole frame (plate and DOM), so a garment
  never slides over the wrong wall.
- T1/T2 "settle" (2%, 900 ms) is off at T0 by rule (BIBLE §3), so nothing
  runs yet. It lands with the first 3D tier.

## Evidence / verification
`tests/e2e/walk.spec.js` (landings, hard cut, the contract at every station,
5 aspects, snap, noon / 21:00 shutter and tint, keyboard path, reduced
motion, short screens), repeated 6× without a flake; `reports/visual/V1.md`.
