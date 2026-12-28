# A-gallery "The Gallery": Scroll Story Bible (V0, revision 1)

The Scene Charter is in [CHARTER.md](CHARTER.md). Field definitions are in `docs/SCROLL_STORY.md` §4–§5. Shared rulings are in [../CROSS_REVIEW.md](../CROSS_REVIEW.md).

Units:
- `vh` and `vw` are fractions of the viewport: 390 × 780 on the phone, 1440 × 900 on desktop.
- Progress is in viewport-heights of scroll.
- Shadow offsets: x in vw, y in vh (one unit system, CROSS_REVIEW).

Numbers marked "(ADR 0008)" depend on that proposed ADR.

---

## 0. Global constants

| Constant | Value |
|---|---|
| Lens | 40 mm full-frame equivalent, rectilinear, f/8, deep focus |
| Camera height | 1.30 m, level, verticals parallel |
| Key | Sun from screen-left, 24° elevation, 50° to the back wall plane, 5,200 K. Fill 6,500 K at 16:1 (dark) or 4:1 (bone). |
| Source aspect | Portrait 9:16 (P) and landscape 16:9 (L), composed separately |
| Interior chroma | ≤ 6 (LCh) |
| Garment | A DOM `<img>` on every tier (ADR 0007). The canvas and plates draw only the backdrop and the shadow. |

## 1. The building (plan in words)

```
LANE (K09) ─ brick facade, sun from left; generated, no claim it is the owner's shop
   │ door 1.1 × 2.2 m
FOYER 6 × 6 × 5.4 m  ─ window in the left wall · hero plinth centre of the back wall (K01)
   │                   low sal door, back wall far left (Back Room, S-19) · opening 1.6 × 3.2 m back-right (K02, desktop)
HALL 4.2 × 22 × 4.2 m ─ clerestory in the left wall · piers 0.6 m deep every 3.6 m (K03)
   │                   bays 3.0 w × 1.8 d, each with a 0.6 m slit window in its left side face (K04)
   │ far end: low door 0.9 × 2.1 m (K05)
PLINTH CELL 3.6 × 3.6 × 4.8 m ─ clerestory slot 2.4 × 0.4 m at 4.0 m in the left wall (K06)
── cut ── ATELIER 5 × 9 m (only if rooms.atelier.enabled): ribbon window left, sal table 3.6 × 1.0 m (K07), counter (K08)
── cut ── LANE (K09) ── push or walk in ── FOYER (K01)          BACK ROOM 2.4 × 3.0 m (K10, unlisted)
```

**How rooms read on a phone.** At a phone hold, the garment (554 px) and the label (182 px) take 94% of the screen. The room is a thin border, so holds look alike on purpose. The phone's architectural moment is the **K03 hall settle at 1.15 vh**, the first frame after the trust cut that every phone visitor sees. See STORYBOARD §6 for the memory test.

## 2. Keyframes

The garment plane is 0.25 m in front of the back wall at stations. "P d" and "L d" are the camera distances to that plane.

| Key | Room | Camera | Light | Materials | Empty and waiting | Station? | Move to next | Duration |
|---|---|---|---|---|---|---|---|---|
| **K01** | Foyer hero. Also the first and last frame. | Square to the back wall. P d 1.57 m (wall 1.82). L d 2.53 m (wall 2.78), camera 0.32 m left of the plinth so the garment sits at x 0.62. 1.30 m, 40 mm. | Window parallelogram. P: full width, y 0.02–0.77. L: x 0.36–0.90. | Lime. L also has the brick window reveal (x 0–0.03), the deep sill (**chiya prop slot, open hours only**), and the low sal door (x 0.30–0.37) in shade. | Plinth 600 × 200 × 910, bare | **yes** `foyer-hero` | Cut through held `--ground` (trust frame) | Hold 0.90 vh |
| **K02** | Foyer corner (**L only**; no phone route uses it) | 1.2 m right of the plinth, 2.5 m from the back wall, yaw 25° right | Window-light edge at frame left | Lime, sal lintel, an **empty** low sal bench | Opening | no | C1 | Settle 0.10 vh |
| **K03** | Hall passage | 1.5 m into the hall, centred, yaw 0 down 22 m | Clerestory rectangles on the floor and the pier faces | Lime. Pier rhythm; bays hidden. | n/a | no | C2 | Settle 0.10 vh (the phone's architectural frame) |
| **K04** | Gallery bay (reused) | Square into the bay. P d 1.57, L d 2.53. 1.30 m. | Slit window left. 0.9 m band. P: full width, y 0.03–0.78. L: x 0.40–0.84. | Lime | Plinth, bare | **yes** `gallery-bay` | Cut to K03/C2 (next) or K05 | Hold 0.75 vh |
| **K05** | Hall end | 3.5 m from the end wall, centred | Clerestory rectangles. The doorway is black (dark) or taupe (bone). | Lime, sal door frame | Low open door | no | T2: C3. T1: plate push (p + fg door-frame alpha). | Settle 0.10 vh |
| **K06** | Plinth cell | Square. P d 1.57, L d 2.53, garment at x 0.62 on L | Clerestory pool. P: full width, y 0.02–0.77, dark above. L: x 0.42–0.82. Elsewhere L\* 6–10 (dark) or 55 (bone). | Lime | Plinth, bare | **yes** `plinth` | Cut through held `--ground` | Hold 0.75 vh |
| **K07** | Atelier table (**only if enabled**) | Table's near end, looking along it | Ribbon window left, raking the table | Sal top, lime | Blank kraft paper (pencil lines only), steel tape, chalk cake, closed shears. **No cloth.** | no (DOM detail strip) | T2: C4. T1: plate truck. | Hold 0.70 vh |
| **K08** | Counter | Square to the counter, 2.2 m | Window left, a line of daylight at the door's left edge | Sal counter, lime | Closed blank ledger, steel tumbler. **Prop slots:** chiya (open hours), diyas (Tihar dates). | no (DOM bag) | Cut through held `--ground` | Hold 0.60 vh |
| **K09** | Lane | 5 m from the facade, square | Sun raking along the facade from the left | Brick under limewash, sal door frame, stone step | Open door. **Prop slot:** marigold line on the lintel (Dashain/Tihar). No sign. | no (DOM "Find us") | T2: C5. T1: plate push (p + fg reveal alpha), then cut to K01. | Hold 0.70 vh |
| **K10** | Back Room (unlisted) | Doorway view | Small window left, a square of light on the floor | Whitewashed lime, sal chair | Empty chair, one iron nail | no (DOM note) | Cut to K01 | Hold 0.75 vh |

## 3. Clips (24 fps source) and where each is used

| Clip | From → to | Move | Source | Frames | Phone T1 | Desktop T2 |
|---|---|---|---|---|---|---|
| C1 | K02 → K03 | Forward 4.0 m through the opening, yaw 25° → 0° | 2.5 s | 60 | **not used** | 1-in-2 → 30 |
| C2 | K03 → K04 | 2.0 m down the hall, 90° right arc, settle square. **The plinth enters only in the last 16 frames.** | 2.0 s | 48 | 1-in-2 → 24 | 1-in-2 → 24 |
| C3 | K05 → K06 | Push through the low door | 2.5 s | 60 | **plate push** | 1-in-2 → 30 |
| C4 | K07 → K08 | Pan 30° right while trucking 1.5 m (pan-and-settle) | 2.0 s | 48 | **plate truck** | 1-in-2 → 24 |
| C5 | K09 → K01 | Walk 8.3 m through the door to the plinth (loop) | 4.0 s | 96 | **plate push, then cut** | 1-in-3 → 32 |
| | | **Total source** | **13.0 s** | **312** | **24 frames** | **140 frames** |

All frame counts in the T1/T2 columns are (ADR 0008).

**Plate push or truck (T1 phone, and the missing-frames fallback everywhere):**
- Bound to progress: the base still and one alpha foreground plate.
- Push: scale 1.00 → 1.18, translateY of the base at depth 0.30 and the foreground at 1.35.
- Truck: translateX −8%.
- Every push ends in a cut. Implemented with the shared "plate transforms: translate, scale, clipRect" engine requirement.

## 4. Stations

### 4.1 Calibration geometry (re-derived for the 554 px image box)

The reference garment is 1.00 m including the hanger. Hook at 1.95 m, hem at 0.95 m.

**Phone, portrait.** Vertical field of view 48.5°, tan(24.2°) = 0.449.
- Image box: y 44–598 = 554 px = **0.710 vh**. The frame is 1.00 / 0.710 = **1.408 m** tall at the garment plane (this is `mPerVh`).
- Distance d = 1.408 / 0.899 = **1.57 m**.
- Garment centre y = (0.0564 + 0.7667) / 2 = 0.412. That is 0.088 vh = 0.124 m above the horizon, so the camera is at 1.45 − 0.124 = **1.33 m (≈ 1.30 ✓)**.
- Plinth face 50 mm behind the garment plane (d 1.616). For the arris to land at y 0.7667, it must sit 1.616 × (0.2667 × 2 × 0.449) = 0.387 m below the camera, so the **plinth top is at 0.913 m (910)**.
- Hem at y 0.7667, d 1.566: 0.925 m. That is **15 mm above the plinth top, 50 mm in front of its face**, so they do not intersect.
- Plinth back edge (d 1.816) projects to y **0.737**.
- Shadow with standoff 0.25 m: dx = 0.25 / tan 50° = 0.21 m; dy = 0.25 × tan 24° / sin 50° = 0.145 m.
  - In px: 0.21 / 1.408 × 780 = **116 px = 0.298 vw**; 0.145 / 1.408 = **0.103 vh = 80 px**.

**Desktop, landscape.** Vertical field of view 33.4°, tan(16.7°) = 0.300.
- Garment height ≤ 0.66 vh = 594 px, so the frame is 1.515 m tall (`mPerVh`) and d = **2.53 m**.
- Plinth arris (d 2.58): 0.39 / 2.58 = 0.151, so y = 0.5 + 0.5 × 0.151 / 0.300 = **0.752**.
- Hem at y 0.753 (hook 84 px + 594 px = 678 px): 0.917 m, which is 7 mm above the plinth top. Back edge at y **0.734**.
- Shadow: 0.21 / (1.515 × 1.6) = **0.087 vw (125 px)**; 0.145 / 1.515 = **0.096 vh (86 px)**.

**What the engine derives.** The engine computes these offsets from `{standoff, azimuthToWall, elevation, mPerVh, aspect}`. The values above are the expected outputs for the V1 unit test.

### 4.2 Station specs (manifest form, CROSS_REVIEW schema)

```json
{
  "light": { "from": "left", "elevation": 24, "azimuthToWall": 50, "cct": 5200 },
  "anchor": { "mode": "hang", "hook": "auto" },
  "shadow": { "standoff": 0.25, "planes": ["wall", "plinthTop"],
              "blur": { "dark": 0.008, "bone": 0.023 }, "opacity": { "dark": 0.50, "bone": 0.30 },
              "plinthTop": { "standoff": 0.05, "opacity": 0.35 } },
  "rod": { "fromY": 0, "widthPx": 2, "ink": "color-mix(in srgb, var(--ink) 80%, var(--ground))", "shadowOpacity": 0.4 },
  "enter": { "mode": "fade", "ms": 280, "firstPaint": "none" },
  "calibration": {
    "phone":   { "hookAt": { "x": 0.50, "y": 0.0564 }, "hookMinY": 0.0564,
                 "imageBox": { "top": 0.0564, "bottom": 0.7667 }, "garmentHeight": 0.710, "fit": "height",
                 "wide": { "noCropMaxR": 0.714, "bleedMaxR": 0.80, "bleedPerSide": 0.06, "above": "stationPose|exclude" },
                 "floorY": 0.7667, "plinthTopBackY": 0.737, "mPerVh": 1.408,
                 "dock": { "mode": "bottom", "fill": "solid", "heightPx": 182, "topY": 0.7667 } },
    "desktop": { "hookAt": { "x": 0.62, "y": 0.093 }, "garmentHeight": { "max": 0.66 }, "fit": "height-then-width",
                 "floorY": 0.752, "plinthTopBackY": 0.734, "mPerVh": 1.515,
                 "dock": { "mode": "side", "fill": "solid", "cols": [1, 3] } }
  },
  "stations": [
    { "id": "foyer-hero", "key": "K01", "hold": [0.00, 0.90], "slot": "hero",
      "litField": { "phone": [0.00, 0.02, 1.00, 0.77], "desktop": [0.36, 0.03, 0.90, 0.77] }, "desktopMaxWidth": 0.46 },
    { "id": "gallery-bay", "key": "K04", "repeat": "collection[i]", "holdLength": 0.75,
      "litField": { "phone": [0.00, 0.03, 1.00, 0.78], "desktop": [0.40, 0.03, 0.84, 0.78] }, "desktopMaxWidth": 0.38 },
    { "id": "plinth", "key": "K06", "holdLength": 0.75, "slot": { "route": "piece", "home": "pick" },
      "litField": { "phone": [0.00, 0.02, 1.00, 0.77], "desktop": [0.42, 0.03, 0.82, 0.77] }, "desktopMaxWidth": 0.34 }
  ],
  "plates": { "runtimeLight": { "room": true, "plinth": true, "reveal": true, "fg": true, "shadow": false, "props": false } }
}
```

- **Desktop `maxWidth` from `litField`:** half-width = min(x − x0, x1 − x) − 0.03.
  - K01: min(0.26, 0.28) − 0.03 = 0.23, so **0.46**.
  - K04: 0.19, so **0.38**.
  - K06: 0.17, so **0.34**.
  - On desktop, height is a maximum: if the width cap binds, the garment shrinks.
  - The cover line sits in cols 1–4 (it ends at x 0.322). The K01 garment's minimum left edge is 0.62 − 0.23 = 0.39, so they never overlap.
- **Hook rules:**
  - The hook tip is auto-detected at publish. Hooks taller than 12% of the image are rejected.
  - The hook never sits under the bar (hook y ≥ 44 px).
  - The desktop hook at y 0.093 (84 px) clears the 56 px bar by 28 px.
- `slot: "pick"` resolves to `home.pick.slug` while `now − home.pick.setOn ≤ 7 days`, otherwise to `collection[3]`. No product is hard-coded.

### 4.3 Engine requirements used by A (from the shared CROSS_REVIEW table)

- Garment as a DOM `<img>` (ADR 0007).
- `anchor.mode: "hang"`.
- Wall-plane shadow from the alpha, plus the plinth-top plane (A-only).
- Derived shadow offsets.
- One Dock component: `bottom` on phone, `side` on desktop, solid fill.
- Hold = still.
- Plate transforms, used for pushes and trucks.
- DOM rects anchored to plates: the S-19 low door on desktop K01.
- A runtime-light flag per plate.
- Held `--ground` cuts.
- `repeat` stations.
- The decoded-pixel budget.
- Missing-frames fallback = plate push.
- The plate QA script.
- Enter mode `fade`.
- The code-drawn rod.
- Masked dust and steam.
- The no-JS per-size `wa.me` baseline.

## 5. Compositing rules (scenario law)

1. The garment `<img>` is shown only during holds.
   - It fades in over 280 ms at hold entry, **except at first paint** (the LCP element shows at once).
   - It leaves on the cut, at 0 ms.
2. Nothing renders in front of the garment element: no plates, motes, steam or DOM. Motes and steam are masked out of the image box plus 8 px.
3. The wide-garment rule is CROSS_REVIEW ruling 5. A garment is never shown below 0.710 vh on phone at a station.
4. Lit field: the garment box plus a 3% margin lies inside `litField`. QA: luma range inside the box ≤ 8%.
5. The shadow is `--ink` at the stated opacity, multiplied onto backdrop layers only. The night tint never applies to the shadow layer.

## 6. Publish gate per piece (data, not code; needs the admin preview from CROSS_REVIEW owner §4)

It computes or asks for:
- `r = w/h`, and the wide rule;
- hook present and its height ≤ 12%. With no hook, the anchor falls back to the shoulder line at y 0.0564 + 0.03;
- halo ≤ 2 px;
- `lightSide`: auto-guessed, then confirmed by the owner. A wrong side is a **warning** asking for a reshoot ("Turn the garment so the window is on your left"). **Never mirrored.**
- a hung "station pose" for r > 0.80.

Cut-out sizes:
- Phone: 1108 px tall, ≤ 90 KB AVIF.
- Desktop: 1300 px tall, ≤ 120 KB.
- Index thumbnail: 96 × 128, ≤ 4 KB.

## 7. Loop closure

- **Desktop T2:** C5 is generated with K09 → K01 first and last frames. It is accepted at SSIM ≥ 0.98, or the last 6 frames cross-dissolve into K01 (backdrop only).
- **Phone T1:** the K09 plate push ends in a cut to the K01 still.
- Either way the loop ends on the **empty** plinth behind the footer.
- "Back to the door ↑" / "ढोकामा फर्कनुहोस् ↑" scrolls to 0. The backdrop is identical, and the hero appears there (with the 280 ms fade, since this is no longer first paint).

## 8. Runtime-coded elements

| Element | Rule |
|---|---|
| Hours | `Tenant.settings.fashion_space.hours` (weekly). Server and cached pages show weekly hours only. "Open now / closed" is computed **client-side** in Asia/Kathmandu time after hydration. With no JS, never "open now". |
| Night | From local sunset (a 12-row monthly table in world defaults; R-Local verifies) to 06:00. Backdrop plates −1.0 EV (dark) or −0.7 EV (bone) plus a 30% `--ink` wash. The shadow, props and garment are excluded. |
| Closed copy | "Closed now · opens 10:00. WhatsApp orders still work." (STORYBOARD §8). The order channel comes from data. |
| Pre-dawn S-24 | Before 06:30: −0.5 EV, no tint |
| Props | Photographed real objects, lit from the left, cut out once by us. Placed at holds only. |
| Chiya prop | K08 counter and desktop K01 sill, **open hours only**, JS only. Steam wisp (T2, before 10:00, masked). |
| Festival S-23 | Diyas on K08 and marigold on the K09 lintel, from `world.festivals` dates |
| Light drift | ±6 px parallax of p1 vs p2, T2 only |
| Secrets | S-07 masked motes (K01, idle 40 s). S-08 breathing room (K06, 20 s: backdrop −0.3 EV; **the label never hides**). S-19 low door (desktop K01, a real `<button>`) → K10. S-29 spools at K08, K09, K10 and the K02 bench (desktop). S-05 chalk lines on K07's paper (only if the Atelier is enabled). |
| Stock | Client `no-store` fetch on each hold's entry. **Priority:** (1) current hold's stock, (2) next hold's still, (3) next cut-out(s), (4) the 3D chunk if not yet loaded (frames need the canvas), (5) clip frames on the density ladder. Until it returns, the render-time status shows with its "as of" time. |

## 9. Budgets (arithmetic)

### 9.1 Assumptions (V4 replaces these)

- About **58 KB per megapixel** of AVIF (from the feasibility review: 30 KB per 0.52 MP).
- **Motion frames:** phone 540 × 1080 (0.58 MP) ≈ **33 KB**; desktop 960 × 600 (0.58 MP) ≈ **33 KB** (ADR 0008).
- **Hold stills:**
  - Phone P 1080 × 2160: ≤ 70 KB for K01/K04/K06 (plain lime), ≤ 90 KB for others.
  - Desktop L 1600 × 900: ≤ 90–100 KB.
  - Stills are decoded at canvas resolution, ≤ 1024 px on mobile (ADR 0008).
- **Alpha plates:** p2 20 KB, p3/fg 25 KB. Baked hero shadow 12 KB (T0 only; T1/T2 derive shadows from the alpha).
- **Cut-outs:** phone 90 KB, desktop 120 KB, thumbnail 4 KB. Detail stills 35 KB each. Shop-front photo 60 KB (phone) / 80 KB (desktop). Props ≤ 6 KB. Video poster 8 KB.

### 9.2 T0 (before `load`, no interaction)

- Phone: p1 70 + p2 20 + p4 12 + hero 90 = **192 KB ≤ 450 ✓**.
- Desktop: p1 90 + p2 20 + p3 25 + p4 12 + hero 120 = **267 KB ≤ 450 ✓**. The K02, K03 and K04 stills are deferred to after `load` + idle.

### 9.3 T1 phone, home walk (ADR 0008)

| Room | Arithmetic | KB |
|---|---|---|
| **First room** (before scrolling past the hero) | T0 192 + video poster 8 + K03 P still 90 + K04 still 70 + cut-outs c0, c1 180 + C2 24 × 33 (792) | **1,332 ≤ 1,500 ✓** |
| Gallery (rest) | cut-out c2 | 90 |
| Plinth | K05 90 + K05 fg 25 + K06 70 + pick cut-out 90 | 275 |
| Atelier (if enabled) | K07 90 + 3 detail stills 105 | 195 |
| Counter | K08 90 + prop 6 | 96 |
| Street | K09 90 + K09 fg 25 + shop-front 60 | 175 |
| **Whole walk** | 1,332 + 90 + 275 + 195 + 96 + 175 | **2,163 ≤ 3,000 ✓** (1,968 without the Atelier) |

- Opening "All 12" adds 12 × 4 = 48 KB of thumbnails.
- If V4 finds the K05 plate push poor, C3 at 1-in-3 (20 × 33 = 660) still fits: 2,823 ≤ 3,000.

### 9.4 T2 desktop (ADR 0008; per-room caps only, no desktop walk cap)

| Room | Arithmetic | KB |
|---|---|---|
| **First room** | T0 267 + K02 still 100 + C1 30 × 33 (990) + K04 still prefetch 100. The K03 settle reuses C1's last frame. | **1,457 ≤ 1,500 ✓** |
| Gallery | C2 792 + 3 × 120 cut-outs | 1,152 |
| Plinth | K05 100 + C3 990 + K06 100 + pick 120 | 1,310 |
| Atelier | K07 100 + C4 792 + details 105 | 997 |
| Counter | K08 100 + prop 6 | 106 |
| Street | K09 100 + C5 32 × 33 (1,056) + shop-front 80 | 1,236 |
| **Walk** | | **6,258** |

**Enhancement bytes:** none planned. The first room's headroom is 43 KB. Any later enhancement is T2 only, after idle, within that room's remaining headroom, and only if V4 shows a visible gain.

### 9.5 JS (CROSS_REVIEW shopper §1)

- **Pre-3D JS:** ≤ 150 KB gz. That is 0.79 s on Slow 4G at 190 KB/s, plus ≈ 1.0 s hydration on the reference phone (0.3 s desktop).
- **3D chunk:** ≤ 400 KB gz. It is fetched at priority 4, so on Slow 4G it arrives about 2.1 s after the first hold's stock and next-hold assets.
- Until then the phone hall dolly uses its plate-push fallback.
- Holds and the buy path never wait for it.

### 9.6 Decoded pixels (CROSS_REVIEW ruling 2)

- **T1 phone (cap 24 MB):**
  - A frame is 540 × 1080 × 4 = 2.33 MB. Ring ±4 = 9 frames = 21.0 MB.
  - The current hold still decoded at 512 × 1024 × 4 = 2.1 MB.
  - Total **23.1 MB ✓**.
  - Plate pushes hold 2 layers × 2.1 MB = 4.2 MB, with no ring alive.
- **T2 desktop (cap 48 MB):**
  - A frame is 960 × 600 × 4 = 2.30 MB. Ring ±8 = 17 frames = 39.2 MB.
  - Still 1600 × 900 × 4 = 5.8 MB.
  - Total **44.9 MB ✓**.
- Bitmaps are `close()`d on leaving the ring. The garment is a DOM image and outside this count.

## 10. Generation count

- **Stills:** 10 keyframes × 2 finishes × (P + L), minus K02 P (not used) = **38**.
- **Clips:** C1 L only; C2–C5 P and L. That is 9 per finish = **18**.
- **V2 subset:** K01, K04, K06 × P/L × dark/bone = **12 stills**, **A-dark first**. Composites use 3 real garments: shirt, long kurta, boxy tee in station pose.

## 11. V1 grey-plate spec (no generation)

- Each keyframe becomes a flat plate:
  - wall `color-mix(--ground 82%, --ink)`;
  - lit field `--ground`;
  - plinth `--ground` with a 1 px `--hairline-strong` arris at `floorY`;
  - hairline perspective lines for passages.
- Clips become plate pushes (1.00 → 1.18) and cuts.
- Real cut-outs as DOM `<img>`, real derived shadows, real Dock.
- V1 measures:
  - the 554 px box and hook ≥ 44 with 5 aspects (shirt, long kurta, boxy tee, lehenga hung from the waistband, coat);
  - the timed paths in STORYBOARD §5, including JS and hydration;
  - the 1.00 vh hero → bay 1 passage;
  - the memory test in STORYBOARD §6;
  - the empty-plinth reading at about 8 s;
  - the `wa.me` hand-off from TikTok, Instagram and Facebook in-app browsers.
