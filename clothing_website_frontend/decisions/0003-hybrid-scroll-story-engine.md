# 0003: Hybrid engine: generated backdrop, code-composited garments

- Status: Proposed. Must be proven in the G1b spike before Phase 2. **Amended by 0007:** garments are DOM `<img>` on every tier, not canvas planes. Frame sizes are pending 0008.
- Date: 2026-12-20
- Deciders: founder, engineering

## Context
Two sources describe Layer 1 differently:

- Spec §8: hand-built Three.js rooms, a rail camera on splines, T0 plates baked
  from the live scene.
- Master prompt §7 (ranks higher): AI-generated keyframes → clips → frame
  sequences scrubbed by scroll on a canvas; T0 = approved keyframe stills as
  depth layers; and law 4.7, "AI makes rooms, light, rails, tables, doors. AI never
  makes the garment."

Both keep: T2 realtime / T1 reduced / T0 baked; commerce in DOM; Three.js only
in `src/scenes/`; one raking key light from the left.

## Decision
- **Backdrop** = generated environment frame sequence, drawn by scroll progress.
  T2/T1 draw it inside the persistent WebGL canvas (as a texture on a
  screen-aligned plane) so that garments, shadows and runtime light share one
  renderer. T0 uses the approved keyframe stills split into depth plates with CSS perspective.
- **Garments** = real cut-out photos composited by code (`GarmentPlane`) only
  at **stations**: held points in a clip, each with a calibrated floor line,
  anchor, scale and light direction recorded in the clip manifest. Shadows are
  derived from the cut-out alpha and fall right.
- **Camera moves happen between stations.** No garment is composited during a
  dolly, so we never have to match a 3D camera to a generated clip mid-motion.
- **Runtime light** (night tint, festival light) affects the backdrop only.
- **Scroll:** native scroll drives the progress store. A smoothing library
  (Lenis) is added only if it measurably improves desktop feel within budget;
  touch keeps native momentum.

## Consequences
- Stores need no 3D artist: generated rooms per archetype, real photos per store.
- Frame bytes are the main risk (one 5 s clip ≈ 3.6 MB naive at 960w). The engine
  must load progressively with per-tier frame caps (SCROLL_STORY.md §3).
- "Realtime" at T2 means realtime compositing, light and parallax over a
  pre-rendered environment, not free-roam geometry. Walk mode (spec §9.7) is
  limited to station-local look-around unless a later ADR adds geometry.
- Archetypes, not individual stores, own a scroll story. A store chooses an
  archetype and supplies photos; per-store generation is optional and later.

## Evidence / verification
G1b must show, on the reference mid-range Android over Slow 4G: T0 ≤ 450 KB;
the first clip scrubs without visible stalls at the chosen density; one garment
composited at a station with a believable shadow; heap stable after 10 trips.
If any of these fails, return to this ADR before Phase 2.
