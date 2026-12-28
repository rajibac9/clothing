# Scroll Story: process and asset contract

The site is one continuous building: **Foyer → Gallery → Plinth → Atelier →
Counter → Street**, plus an unlisted **Back Room**. The camera moves; the
world persists; the last frame of the journey is the first frame.

> **Status:** the master prompt's Appendix A was never supplied. Two candidate
> Bibles are drafted instead, one per visual scenario, in `story/scenarios/`
> (see [VISUAL_PHASE.md](VISUAL_PHASE.md)). No generation starts until the
> founder approves one in `story/APPROVALS.md`.

---

## 1. Who makes what

| Made by AI (generated) | Made by code (runtime) | Made by the store (real) |
|---|---|---|
| Rooms, architecture, materials | Garment compositing and its shadow | Every garment photo |
| Light (one raking key from the left) | Night tint by Asia/Kathmandu time | Detail stills (hem, stitch, label, fabric) |
| Rails, tables, plinths, doors, empty hangers | Open/closed sign, hours | Turntable / reel videos |
| Camera dollies between stations | Prices, stock, sizes (DOM) | Words (with our editing) |
| | Festival light, secrets | |

**AI never makes a garment, a model wearing a garment, or anything that could
be read as the store's stock.** If a generated frame contains a garment-like
object, it is rejected.

## 2. The four steps (each one gated)

1. **Keyframes only.** Generate stills for every keyframe in the Bible. Put
   them in `story/keyframes/<archetype>/Kxx-vN.png` with the prompt and seed in
   a sidecar `.md`. **Show them and wait for written approval**, recorded in
   `story/APPROVALS.md` (who, date, which version). No clips before approval.
2. **Clips from approved keyframes.** Each clip goes from one approved keyframe to the next.
   The last clip ends on K01, so the loop closes. Reject any clip that drifts in
   light direction, changes architecture, or invents objects.
3. **Export frame sequences.** 24 fps source → AVIF (+ WebP fallback) at
   **960w (mobile)** and **1600w (desktop)** into `public/assets/story/<archetype>/<clip>/` (only `/assets/*` passes the host proxy),
   with a `manifest.json` (frame count, dimensions, stations, bytes).
   Scrubbed by scroll on the canvas behind all content.
4. **T0 plates.** From the approved keyframe stills, split into 3–6 depth layers
   (wall, floor, mid, front, shadow) as AVIF with alpha. **≤ 450 KB in total**,
   zero Three.js bytes.

## 3. The byte problem (must be solved in the G1 spike, not later)

Naive scrubbing does not fit the budget:

```
one 5 s clip × 24 fps = 120 frames
120 frames × ~30 KB (960w AVIF) ≈ 3.6 MB   ← for one room, on 4G
home scene budget                = 1.5 MB   (spec §15.2)
```

So the engine **must** load progressively, and the spike must prove it on the reference device:

- **Density ladder:** load keyframes → every 8th frame → every 4th → every 2nd → all,
  stopping where the tier's budget is hit. T1 mobile targets roughly 1-in-3 frames.
  Scrubbing between loaded frames holds the nearest frame. No interpolation blur.
- **Room-scoped loading:** only the current clip plus the next one; nothing on Save-Data beyond T0.
- **Hard cuts are cheap:** a cut costs zero frames. Archetypes that prefer cuts (streetwear) are lighter.
- **Measure, then set the per-tier frame caps** in `story/<archetype>/manifest.json`. Record the numbers in `reports/`.

If the spike shows the budget cannot be met with acceptable smoothness, stop
and decide with the founder (fewer frames, shorter clips, or more hard cuts).
Do not quietly blow the budget.

## 4. Stations (where garments live)

A station is a held point in a clip where the camera is still long enough to
look at one garment. Each station in the manifest records:

```json
{
  "id": "gallery-02",
  "frame": 212,
  "hold": [204, 236],
  "floorY": 0.83,
  "anchor": { "x": 0.58, "y": 0.83 },
  "garmentHeight": 0.72,
  "light": { "from": "left", "elevation": 28 },
  "slot": "collection[1]"
}
```

- `garmentHeight` is a fraction of the viewport height. On phones it must be ≥ 0.70 (the "massive product" rule).
- `slot` binds a station to data (the hero piece, or the nth piece of the featured collection), never to a hard-coded product. Owners change products; stations stay.
- The shadow is generated from the cut-out alpha, offset right according to `light`, and drawn on the floor, not on the garment.

## 5. Bible template (`story/BIBLE.md`)

One row per keyframe. All fields required before generation.

| Key | Room | Camera (position, height, lens, direction) | Light (time of day, key from left, quality) | Materials | What is empty and waiting (rail, plinth, table) | Station? | Move to next (dolly / hard cut / settle) | Duration (s) |
|---|---|---|---|---|---|---|---|---|
| K01 | Foyer (exterior → threshold) | … | … | … | … | no | dolly | … |
| K02 | Foyer (inside) | … | … | … | hero plinth | yes | dolly | … |
| K03 | Gallery | … | … | … | rail 1 | yes | cut | … |
| … | … | … | … | … | … | … | … | … |
| Kn | Street → back to K01 | … | … | … | … | no | dolly to K01 | … |

Per archetype, the Bible also fixes one sentence of idea, three materials, the
light quality, and what never moves. That is the Scene Charter (spec §8.2),
and it is written before any generation.

## 6. Acceptance per archetype

- [ ] Keyframes approved in writing (`story/APPROVALS.md`).
- [ ] Light direction consistent across every frame (raking from the left).
- [ ] No garment or garment-like object in any generated frame.
- [ ] Loop closes: last frame equals the first (visual diff under threshold).
- [ ] T0 plates ≤ 450 KB; home frames within the per-tier caps measured in the spike.
- [ ] A composited real garment at every station passes the 390×780 test and its shadow agrees with the room.
- [x] Generation tool, model, licence/terms for commercial use recorded in `research/`: Gemini platform, [research/generation/q2-tools-and-licences.md](../research/generation/q2-tools-and-licences.md), [ADR 0015](../decisions/0015-gemini-platform-for-generation.md) (2026-12-20).
