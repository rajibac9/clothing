# B: The Shutter. Keyframe Bible (V0 rev 1.2, paper)

> Fills the template in `docs/SCROLL_STORY.md` §5 for scenario B. Generation
> is blocked until a row exists in `story/APPROVALS.md`. Each key is generated
> once per dressing (`concrete`, `textile`; CHARTER §8) with identical
> cameras. **(ADR 0008)** marks numbers that depend on that proposed ADR. The
> garment is a DOM `<img>` on every tier (ADR 0007).
>
> **rev 1.1 (2026-12-20, founder decision after V1):** `door` desktop x
> 0.36 → **0.50**. Phone and desktop are crops of one K02 master, so a 40 cm
> bar can only sit under one x; at 0.36 the desktop garment hung 22 cm off
> it. The side dock now sizes itself (§3, "Desktop").
>
> **rev 1.2 (2026-12-20, founder approval of [ARCHETYPES.md](ARCHETYPES.md)):**
> one story, one engine, **a structural profile per archetype** (§10).
> Streetwear keeps the rev 1.1 walk unchanged. Traditional gets the register
> before the rail, a `rail-b` camera, the B4a atelier cut, a **fold**
> threshold (plank doors, P2 drawn twice), soft station light and a
> colophon-and-branches footer. No new masters: K06 joins the home walk for
> atelier stores. Textile K01a/K01b/K02 prompts change (PROMPTS rev 1.2).

---

## 1. One shop, fixed geography (every key obeys this)

```
                         N  (street; K01 camera on the opposite pavement, 7.0 m from the facade, facing S)
   ───────────────────────────────────────────────────────────────────────
   neighbour shutter │ pier │■■■■■■■■ OPENING 2.4 × 2.6 m ■■■■■■■■│ pier │ neighbour shutter
   (always closed)   │ 0.4  │  shutter box 2.60–2.85 m, signboard   │ 0.4  │ (always closed)
                     │      │  2.90–3.40 m, slab edge 3.55 m        │      │
          EAST wall ─┤ K02 door bar   0.5–1.1 m from front        │      ├─ WEST wall
   (stations; camera │ K03 bay A      1.6–2.6 m                   │      │
    faces E, so the  │     column / sal post 2.8–3.0 m            │      │
    door is always   │ K04 bay B      just before the column/post │      │
    frame-left)      │ K06 tailor's table 4.2–5.4 m               │      │
                     │ K07 counter, back, 5.0–6.0 m ──────────────┤ stair up (K08/K09/K10)
   ─────────────────────────────── 3.2 m wide × 6.0 m deep, ceiling 2.9 m ─
```

**Station constants (all hanging stations):** 50 mm equiv., camera 2.2 m from
the wall, 1.45 m high, level, facing the wall square-on. Bar/rail top at
2.05 m, stand-off 6 cm. Floor never in the phone crop. Every garment shares
one physical scale.

**Masters:** square, generated at ≥ 2048 px, upscaled ×2 with a
**non-generative** upscaler, then cropped to:
- **phone** 1:2 → holds/plates 1080×2160; **motion frames 540×1080 (ADR 0008)**
- **desktop** 16:10 → holds/plates 1600×1000; **motion frames 960×600 (ADR 0008)**

Crop windows are `x0–x1, y0–y1`, master-normalised, y down.

## 2. Keyframe table

| Key | Room | Camera (position · height · lens · direction) | Light | Materials | Empty and waiting | Station? | Move to next | Scroll (phone screens) / clip |
|---|---|---|---|---|---|---|---|---|
| **K01** (a: shutter down → P2; b: opening inpainted, shutter up → P1) | Foyer / Street | Opposite pavement, 7.0 m from facade · 1.45 m · **28 mm (65°)**, master 8.9 m wide · due S, frontal, level. **Phone** x 0.30–0.70, y 0.20–1.00 (3.57 × 7.13 m; 109 px/m: board y 80–135, opening y 167–452). **Desktop** x 0.10–0.90, y 0.228–0.728 (7.12 × 4.45 m; 202 px/m: board y 93–194) | Facade in open shade; eastern street sky from left models the corrugations; low sun strips on paving; kerb and drain shadows fall right. 06:45, late Oct, clear | Zinc shutter, plastered RCC piers, blank off-white enamel signboard (no letters), paving, precast drain slab, neighbours' closed shutters | Blank board (DOM brand goes here); interior in the opening (K01b): dim back wall, counter edge | no | **Shutter rises**: P2 `translateY` + `clipRect` to the opening; camera locked. Open: 15%→100% over 0.40 screen. Closed: 0→100% over 0.30 screen + 0.15 hold → **hard cut** | 0.45 total; 0 frames |
| **K02** | Plinth / home hero: door bar | Inside, 2.2 m from the E wall · 1.45 m · 50 mm (40°), master 1.58 m · due E. **Phone** x 0.31–0.69, **y 0.077–0.837** (0.60 × 1.20 m; window top 2.118 m). **Desktop** x 0–1, y 0.07–0.695 (1.58 × 0.99 m) | North skylight through the opening at frame-left, grazing ~20°; ~1 EV falloff left→right. No sun on wall | Plaster wall; left pier's inner edge catching light; rolled shutter's bottom rail at top-left (desktop only); 40 cm iron bar, two brackets | **Door bar, empty** | **yes** `door` | hard cut | hold 1.2 |
| **K03** | Gallery / home rail: bay A | Same constants, 1.6–2.6 m along the E wall. Phone x 0.31–0.69, y 0.077–0.837. Desktop x 0–1, y 0.07–0.695 | Grazing ~15°, −0.3 EV vs K02 | Plaster; dado band to 0.90 m (just below the phone window's 0.918 m bottom) | **Pipe rail 1.0 m, empty**, no hangers | **yes** `rail-a` (repeat, poses per index) | hard cut | hold 1.2 each |
| **K04** | Gallery: bay B | Same constants. Phone x 0.45–0.83, y 0.077–0.837 (post/column at phone right edge). Desktop x 0–1, y 0.07–0.695 | −0.7 EV vs K02; the column's or post's left face is the brightest vertical | Concrete: plastered RCC column at frame right. **Textile: square oiled sal post, 15 cm, at frame right** (replaces empty pigeonholes). Wall behind the garment plain in both | **Pipe rail, empty** | **yes** `rail-b` | hard cut | hold 1.2 each |
| **K05** | Gallery entry: the rail, wide | Just inside the door, NW corner · 1.45 m · 28 mm · SE | Door light from frame-left, slightly behind; fades to the back | East wall in perspective, floor, unlit batten (concrete) or joists (textile) | The whole empty rail, the empty door bar | no | hard cut | hold 0.8 |
| **K06** | Atelier: tailor's table | 2.2 m from E wall at 4.2–5.4 m · 1.40 m · 35 mm · due E | Door light 4 m away at left, −1 EV | Sal table, black cast-iron treadle machine (no decal), *mudha*, yardstick, chalk, scissors | Bare right half of the table | no | hard cut | route only (`rooms.atelier.enabled`) |
| **K07** | Counter | West side at 5.0 m depth · 1.40 m · 35 mm · ESE | Faint door light from left, −1.3 EV | Concrete: sal counter on steel frame. Textile: *gaddi* + low sal desk. Kraft paper roll on steel dispenser, jute twine | **Counter top, empty** | no | hard cut | route only |
| **K08** | Roof, low (C1 first frame) | **Derived, not generated:** P5 + P6 from the K09 split, with P6 moved up 31% of master height (parapet cap 8% → 39% from the bottom: atan(0.75/1.4) = 28° below the horizon at 1.75 m vs atan(0.20/1.4) = 8° at 1.20 m, against a 32.5° half-FOV) and P5 up 1.5% (mid roofs 20–80 m away; the ridge does not move). P6 is authored 40% taller than its visible part by extending the plain inner face of the parapet downward (cloned plaster, not generated), so shifting it never exposes P5. Phone crop x 0.30–0.70, y 0.20–1.00, so P6 moves 39% vh and P5 1.9% vh | Same as K09 | Same | — | no | rise | start of rise |
| **K09** | Roof, high, valley at dusk | Roof slab, 1.4 m behind the north parapet · 1.75 m · 28 mm · due N | Sun 3° over the western ridge, out of frame-left; long shadows right; haze | Parapet + one clay pot with tulsi (near, P6); mid roofs with two black water tanks; ridge; sky (far, P5) | — | no (visit card + shop-front photo, DOM) | hard cut | 0.8 rise + 1.4 hold; **clip C1** K08→K09, 3.0 s, 72 source frames |
| **K10** | Back Room: the godown | Mezzanine, 2.0 m ceiling · 1.35 m · 35 mm · due E | Small high window at frame-left | Grey steel almirah (closed, no logo), empty slotted shelving | Empty shelves (Back Room only, never on the shopping path) | no | hard cut back | route only |
| **K11 = K01** | Loop: street at the real hour | Identical to K01 (P1+P2) | Runtime tint from the device's Kathmandu-time band (§4) | — | — | no | P2 descends to rest (0% closed / 15% open) | 0.6 + footer |

**Generated per dressing:** K01a, K01b (inpaint of K01a, opening rectangle
only), K02–K07, K09, K10. That is 10 masters × 2 dressings = **20 masters**.
K08 is derived from the K09 split (PROMPTS §1 rule 7), so it registers by
construction.

## 3. Station specs (CROSS_REVIEW engine schema)

The garment is a **DOM `<img>`** positioned over Layer 1 in vw/vh from the
station data. The canvas (T1/T2) or the plates (T0) draw only the backdrop
and the **shadow**, which is derived from the cut-out alpha. Tints never reach
the `<img>`. The hook tip is auto-detected at publish as the topmost opaque
row, and publish rejects hooks taller than 12% of the image. If a cut-out has
no hanger, the kit's **photographed plain steel hanger prop** is drawn at the
rail. Shadow offsets are **derived by the engine** from
{standoff, grazing, elevation} and the crop's metres-per-viewport; nothing is
hand-set.

```json
{
  "id": "door",
  "key": "K02",
  "hold": "still",
  "anchor": {
    "mode": "hang",
    "phone":   { "x": 0.50, "railY": 0.0564 },
    "desktop": { "x": 0.50, "railY": 0.080 }
  },
  "garment": {
    "phone":   { "boxH": 554, "boxTop": 44 },
    "desktop": { "maxH": 0.80, "maxW": 624 }
  },
  "world": {
    "phone":   { "spanX_m": 0.60, "spanY_m": 1.20 },
    "desktop": { "spanX_m": 1.58, "spanY_m": 0.99 }
  },
  "light": { "side": "left", "grazing": 20, "elevation": 25 },
  "shadow": { "plane": "wall", "standoff_m": 0.06, "softness": 0.6, "opacity": 0.28 },
  "dock": { "phone": "bottom", "desktop": "side", "fill": "veil" },
  "enter": "settle",
  "runtimeLight": false,
  "slot": "hero"
}
```

| Station | Key | Phone x / railY | Phone image box | Desktop x / railY | Desktop max H / max W | Light (grazing / elev.) | Slot |
|---|---|---|---|---|---|---|---|
| `door` | K02 | 0.50 / 0.0564 | 554 px, y 44–598 | **0.50** / 0.080 (rev 1.1) | 720 px / 624 px | 20° / 25° | `hero` |
| `rail-a` | K03 | 0.50 / 0.0564 | 554 px, y 44–598 | pose 0: 0.36; pose 1: 0.62 | 720 / 624 | 15° / 22° | `collection[n]` (repeat; pose = n mod 2) |
| `rail-b` | K04 | 0.44 / 0.0564 | 554 px, y 44–598 | 0.58 | 720 / 624 | 15° / 22° | `collection[n]` on `/collection` (n odd); **traditional home walk B4** (rev 1.2) |

**Light quality per dressing (rev 1.2).** Side is always left; only softness
and angle change. The JSON above is the concrete (hard) case.

| Dressing | `shadow.softness` | `light.grazing` (door / bays) | Exposure on K02–K04 |
|---|---|---|---|
| concrete | **0.4** | 20° / 15° | as generated |
| textile | **0.8** | **25° / 25°** | **−0.3 EV** (a cotton blind diffuses the skylight) |

Derived textile shadow (QA reference): grazing 25°, elevation 25°: along-wall
6 / tan 25° = 12.9 cm, drop (6 / sin 25°) × tan 25° = 6.6 cm. Shorter and
softer than concrete. If V2 composites at 390×780 cannot tell the two apart,
the Template Test's light row does not count (ARCHETYPES §8 risk 3).

**Phone arithmetic (390×780):** railY 0.0564 × 780 = **44 px**, so the hook
tip sits exactly on the bar's lower edge and never beneath it. The image box
is 554 px (44–598). The dock is 182 px (598–780). The crop moved up 12 mm vs
rev 0 (window top 2.118 m). Physical check: 554 / 780 × 1.20 m = 0.852 m,
which is a shirt on a hanger at true scale.

**Wide garments** (DESIGN_SYSTEM §4): r ≤ 0.714 no crop; 0.714 < r ≤ 0.80
height-bound with ≤ 6% bleed per side; r > 0.80 needs a hung "station pose" or
the piece stays off stations. **Desktop:** height is a maximum; width is at
most 624 px and never runs under the side dock. The dock is
`clamp(18rem, 26vw, 24rem)` wide, one gutter from the screen edge, on the
side away from the garment; the garment's width is also capped at
2 × (dock edge − garment centre − 1 gutter), and at 2 × (centre − 1 gutter)
on the open side. At 1440 (gutter 46, dock 374): rail-a pose 0 (x 0.36)
keeps the full 624 px and ends at 830; the door (x 0.50) is 507 px wide
(467–973) with the dock at 1020–1394. A shirt at r 0.6 and 720 px tall
needs 432 px, so it is not reduced.

**Expected derived shadow (QA reference only, not config):** stand-off 6 cm,
grazing 20°, elevation 25°: along-wall offset 6 / tan 20° = 16.5 cm and drop
(6 / sin 20°) × tan 25° = 8.2 cm. On phone that is 0.275 vw and 0.068 vh. Bays
(15° / 22°): 22.4 cm and 9.4 cm. V1 compares the engine output with these.

**Settle (2%, 900 ms) with a DOM garment:** the backdrop and shadow scale in
canvas/plates, and the `<img>` scales by CSS `transform` from the same origin
(the rail anchor), driven by one shared clock. Off in T0 and reduced motion.

## 4. Runtime-coded elements (code, never video)

**Hours are required** (`validateWorld()` errors without
`hours[<branch code>]`; CHARTER §9). A **≤ 1 KB inline clock script** runs
before first paint. It reads the inlined weekly hours and the device clock in
`Asia/Kathmandu` and sets `<html data-shop="open|closed" data-sky="…">`. Every
status line is rendered in the DOM in both variants and CSS shows the true
one. Nothing waits for hydration, and a cached page cannot claim "open now",
because the claim is computed on the device. No-JS shows today's hours and the
weekly table, never "open now".

| Element | Applies to | States | Rule |
|---|---|---|---|
| **Open / closed** | Home K01 rest; `/visit` K01; all status lines and status-bearing voice lines | open: P2 rests 15% up on home, 100% on `/visit`. closed: 0% on both | Never blocks or dims shopping. Every closed line leads with `ORDERS ANY TIME`. |
| **Night tint, capped** | Exterior plates only (P1, P2, P5, P6), flag `runtimeLight: true` | pre-dawn 05:00–06:15 → **15%**; day → 0; evening 17:15–18:30 → **10%**; night 18:30–05:00 → **25%** max; `color-mix(in srgb, var(--ink) X%, transparent)` as a flat layer | Signboard, band, dock and garment are DOM and untinted. At 25% over L* 62–78 plates the paving stays ≥ L* 45, so the street reads as a street. Never on K02–K07 or any station. |
| **Festival light** | Exterior plates + one DOM line | `--earth` 6% over exterior plates; DOM `Closed for Dashain, 10–14 Oct. Orders still go out on the 15th.` (from `festivals[]`) | No diyo, no marigolds, no new assets |
| **Frontage swap** | Copy only | `frontage` ≠ `shutter` → "Shutter down" lines become "Closing at" lines | CHARTER §9 |
| **Shutter paint** (optional) | P2 | `bare` (default) / `earth` | Off until V2 proves it |
| **Secrets** (only if `secrets.enabled`) | K01 shutter; neighbour shutter (desktop; **owner opt-in, off by default**); K07 → K10 | Knock (3 taps on a closed shutter): `We heard you. The shop opens at 10:00. Orders are open now.` Neighbour (its shutter lifts 8 cm): `Next door. Say namaste on your way in.` · `छिमेकी पसल। आउँदा नमस्ते भन्नुहोला।` (*native and owner review*). Godown: link `The godown` on `/bag` | Each has a real `<button>`/`<a>`. None gates price, stock or contact |

## 5. Palette caps for plates

- Saturation ≤ 12% on interior clusters > 2% of frame; sky/valley ≤ 25%.
- Station-wall L* 62–78. No pure white (> 95) or black (< 8) areas > 1%
  except the shutter-box shadow.
- Warm-neutral b* +2…+6, never cool interiors.
- Enforced by the **plate QA script** (CROSS_REVIEW engine list), not by eye.

## 6. Byte, frame and memory budget (ADR 0008)

Assumptions:
- Motion frames 540×1080 and 960×600 ≈ 33 KB each (≈ 58 KB/MP, the
  feasibility figure).
- Plates are low-detail plaster and sky; my estimates are ≈ 30–40 KB/MP, to be
  measured at V3.
- Garment cut-out (hero, 2× DPR variant) ≈ 80 KB. B0 band thumbnail
  (144 px tall) ≈ 4 KB. T0 baked shadow ≈ 8 KB. Detail stills ≈ 40 KB each.
  Shop-front photo ≈ 45 KB.

### Clip C1: roof rise, 3.0 s × 24 fps = 72 source frames

| Tier | Density | Frames | KB |
|---|---|---|---|
| T0 | none (P5/P6 plate push) | 0 | 0 |
| T1 phone 540×1080 | 1-in-3 | 24 | 24 × 33 = **792** |
| T2 desktop 960×600 | **1-in-3** (1-in-2 would be 36 × 33 = 1,188, too heavy for the room) | 24 | **792** |
| Missing or late frames | plate push (engine fallback) | — | — |

### Per room (KB), phone / desktop

| Room (ADR 0008 definition) | Contents | T0 | T1 phone | T2 desktop |
|---|---|---|---|---|
| **T0 set** (before `load`) | P1 90/68 + P2 40/30 + P3 70/52 (preloaded) + hero 80 + thumb 4 + baked shadow 8 | **292** ≤ 450 ✓ | — | — |
| **First room** (until past the hero station) | T0 set + prefetch on hero entry: P4 70/52 + collection[0] cut-out 80 | 442 (150 of it after `load`) | **442** ≤ 1,500 ✓ | **374** ✓ |
| Rail room | collection[1] 80 + detail strip 3 × 40 | 200 (lazy) | 200 | 200 |
| Roof room | P5 80/60 + P6 45/33 + shop-front photo 45 + C1 | 170 (lazy) | **962** ✓ | **930** ✓ |
| Night + footer | reuse P1+P2 | 0 | 0 | 0 |
| **Whole home walk** (cap 3.0 MB T1) | | 812 | **1,604** ✓ | **1,504** ✓ |

**Traditional profile (rev 1.2), phone / desktop.** Same T0 set (the fold
reuses P2). The first room shrinks because the block after the door is the
index, which has no images; P4/K04 and collection[0] move to the index's entry.
The atelier cut adds K06 (70 / 52).

| Room | T0 | T1 phone | T2 desktop |
|---|---|---|---|
| T0 set | **292** ✓ | — | — |
| First room | 292 | **292** ✓ | **242** ✓ |
| Whole walk, plates only | 882 | — | — |
| Whole walk, with C1 | — | **1,674** ✓ | **1,556** ✓ |

T0 desktop before `load`: 68 + 30 + 52 + 80 + 4 + 8 = **242** ✓. Plates-only
fallback walk (drop C1): 812 KB phone. Under the strict legacy "all of `/` ≤
1.5 MB" reading, T1 phone with C1 is 1,604 (✗ by 104 KB) and plates-only is
812 (✓). That is the decision ADR 0008 makes.

**JS (separate budgets):**
- Pre-3D JS ≤ 150 KB gz (dock island, PlateStage, bag store) ≈ 0.8 s on Slow
  4G (190 KB/s), then ≈ 1.0 s hydration.
- 3D chunk ≤ 400 KB gz, **T1/T2 only, after idle and after the hero dock is
  interactive**. B's first room needs none of it, because the shutter is a
  plate transform, the garment is DOM, and the first shadow is baked.

### Decoded memory (CROSS_REVIEW ruling 2)

Hold stills are decoded at canvas resolution: phone canvas at DPR 1.1 is
429×858 → 1.47 MB per full plate.

| | Resident set | MB |
|---|---|---|
| T1 phone, first room | P1 1.47 + P2 0.6 + P3 1.47 + P4 1.47 | 5.0 |
| T1 phone, roof room | P5 1.47 + P6 1.47 + C1 ring ±3 = 7 × (540×1080×4 = 2.33) | **19.3 ≤ 24** ✓ |
| T2 desktop, roof room | P5 + P6 at 1600×1000 = 2 × 6.4 + ring 7 × (960×600×4 = 2.30) | **28.9 ≤ 48** ✓ |

Rooms more than 2 hops away are evicted, and bitmaps are `close()`d on leaving
the ring.

## 7. Loading order (written contract for V1)

1. **HTML** (SSR): band with hero facts, dock markup, per-size `wa.me`
   links, inline clock script (≤ 1 KB, before paint), weekly hours.
2. **LCP**: P1 and P2 (`fetchpriority=high`), the one display font face
   (≤ 60 KB, own budget), the 4 KB hero thumbnail.
3. **Right after LCP**: preload **P3 + hero cut-out + its baked shadow**.
4. Pre-3D JS → hydrate the dock island.
5. **On hydration: the hero's stock**, a `no-store` client fetch with
   `priority: "high"`, queued ahead of any further image.
6. **On every station entry**: stock for that piece (high), then prefetch the
   **next station's plate + cut-out** and the current piece's `/piece` RSC
   payload (low).
7. At 70% of the rail section: P5, P6, shop-front photo; on T1/T2, C1 by
   density ladder (key frames first).
8. After idle (T1/T2): 3D chunk; live shadows replace baked ones without a
   visible change.
9. Save-Data / 2G: T0 only; prefetch only the next station; never C1.

## 8. Engine requirements B depends on (from the CROSS_REVIEW table)

DOM-`<img>` garment on every tier (ADR 0007) · `anchor.mode: "hang"` with
auto hook detection · wall-plane shadow from alpha, offsets derived · one
Dock component (`bottom`/`side`, veil fill) · hold = still · plate transforms
`translate` + `clipRect` bound to progress (shutter, roof) · DOM rects
anchored to plates (signboard) · `runtimeLight` flag per plate · held
`--ground` cut frames (B6 index, B5b detail cut) · `repeat` stations with
poses per index (`rail-a`) · decoded-pixel budget · missing frames → plate
push · plate QA script · enter mode `settle` · **B-only:** shutter rest from
open/closed, photographed fallback hanger prop, inline clock script.
**rev 1.2:** profile-selected walk (`B_SHUTTER.profiles[archetype]`) ·
threshold `roll-up` | `fold` (P2 drawn as two half-clips moving outward from
the centre seam by the same progress) · station light per dressing ·
footer composition per profile.

## 9. Loop closure

The home story ends on K01 with P2 at its rest position and the tint of
*now*. It starts the same way. If closed, the two are pixel-identical. If
open, both rest at 15%. **The loop closes on the clock, not on a video
frame.**

## 10. Archetype profiles (rev 1.2, normative)

Approved 2026-12-20 (`story/APPROVALS.md`). Detail, rationale and risks:
[ARCHETYPES.md](ARCHETYPES.md). The profile is chosen by `world.archetype`;
the dressing (`scene.dressing`) still chooses materials.

| | Streetwear | Traditional / bridal | Formalwear | Women's contemporary |
|---|---|---|---|---|
| Walk | B0 B1 B2 B3 B4 B5 (B5b) B6 B7 B8 B9 | B0 B1 B2 B3 **B6** (B5b) **B4 (rail-b)** **B4a** B5 B7 B8 B9 | B0 B1 B2 B3 B5b B4 B5 B6 B7 B8 B9 | as traditional, no B4a |
| Threshold | roll-up | **fold** | roll-up + 900 ms light hold on B3 | fold |
| Rail stations | rail-a ×2 | **rail-b**, rail-a (pose 1) | rail-a ×2 | rail-b, rail-a |
| Footer | rooms → legal | **colophon → branches → rooms → legal** | rooms → legal | colophon → branches → rooms → legal |
| Nav labels | `Rail · Visit · Bag` | `The collection · Visit us · Your bag` | as streetwear | as traditional |

Rules:
- **B3 (the door) is the first station in every profile**, so the path to the
  first garment and its dock is the same everywhere.
- **B4a** (atelier cut) exists only when `rooms.atelier.enabled`; it is a
  `cut` with recipe `offset-5-7` (K06 plate in cols 1–5, process caption in
  7–12), never a station, never carries a garment. On phone the plate is
  full width with the caption below on a hard cut.
- **Fold** rests at the same truth as roll-up: 15% open, 0% closed (clock
  script). No-JS and reduced motion: the same 200 ms cross-fade.
- **Colophon** comes from the optional `world.colophon` (one line, ≤ 80
  characters). None → no colophon line, never invented.
- Copy about the **real** shop's closing ("Shutter down at…" / "Closing
  at…") still follows `locations[].frontage`, not the story threshold.
