# 0009: Build scenario B (The Shutter); A stays on paper

- Status: Accepted. Supersedes 0006.
- Date: 2026-12-20
- Deciders: founder (delegated the choice to engineering: "go for your view… don't spend on the other scenario now")

## Context
Both scenarios passed V0 after one revision (`story/scenarios/*/REVIEW.md`).
The founder asked us to pick one, build it to completion, and only build the
other if the finished one doesn't satisfy.

| Evidence (revised paper numbers) | A: Gallery | B: Shutter |
|---|---|---|
| First room, phone / desktop (ADR 0008) | 1,332 / 1,457 KB | **442 / 374 KB** |
| Whole home walk, phone / desktop | 2,163 / 6,258 KB | **1,604 / 1,504 KB** |
| Decoded memory, T1 phone (cap 24 MB) | 23.1 MB (on the edge) | **19.3 MB** |
| 3D needed for the first room | yes (walk clip) | **no** (plates + DOM) |
| T0 shows the whole story | partly | **yes** (L6 5/5) |
| Generation risk | 5 clips, separate portrait/landscape compositions, ±1.5% plinth placement, loop SSIM 0.98 | **1 clip** (can drop to plates), 20 masters, K08 derived by construction |
| Owner identity (O1 / O6) | 3 / 3 | **4 / 4** |
| Garment on first screen (S2) | **5** | thumbnail on screen 1, full garment at 0.45 screen |
| Price perception, formal/bridal (O4) | **stronger** | weaker |
| Sellers with no walk-in shop | **served** | not served (B requires branch + hours) |

## Decision
Build **B: The Shutter** to completion. Freeze A as paper in
`story/scenarios/A-gallery/` (no further agent or generation spend).

Why B:
1. **Everyone gets the real story.** The shutter and the roof rise are plate transforms, so T0 phones (the bulk of the market) see the same signature moments as flagships, with no WebGL. "Fast is a feature of respect."
2. **It is the cheapest to build and the safest to generate.** The first room needs zero Three.js; WebGL becomes an optional last increment (the roof clip and live shadows).
3. **It is hers.** Her name on her signboard, her street, her real hours and shop-front photo. That matches the persona the product is for (a New Road shop owner) and the "reality over spectacle" belief.
4. **Composites should read as placed.** The station wall is the shoot-guide wall (plain plaster, window light from the left, plain hanger).

## Consequences
- **Online-only sellers are not served by B.** If they become a target before A is built, A's paper is the starting point.
- **Formal and bridal price perception is B's weak point.** The field test must include one such owner.
- **B's S1 fix (product on screen 1) is unproven.** It is the first thing V1 tests.
- The engine rule changes from "must serve both scenarios" to **"keep it data-driven"**: stations, plates, dressings and copy come from manifests and world data, never hard-coded B, so A (or a third story) can be added later without engine rewrites.
