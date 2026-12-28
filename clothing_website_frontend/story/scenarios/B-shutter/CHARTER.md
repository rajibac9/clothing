# B: The Shutter. Scene Charter (V0 rev 1, paper)

> Status: **V0, revised after review** (`REVIEW.md`, `../CROSS_REVIEW.md`).
> Nothing here authorises generation (see `story/APPROVALS.md`). Brief:
> `docs/VISUAL_PHASE.md` §1, column B. Numbers marked **(ADR 0008)** depend on
> that proposed ADR being approved. The garment is a DOM `<img>` on every tier
> (ADR 0007).

---

## 1. The idea in one sentence

**Her shutter goes up and morning light lands on a plastered wall, where the
one piece she hung on the door bar is waiting. The site is that shop, kept as
calm as it is at the moment it opens, and the piece and its price are named
before the shutter has even moved.**

The motif is the **vertical reveal**: the shutter rises at the start, and at
dusk the camera rises over a parapet. Both are rigid vertical moves, so
layered plates reproduce them almost exactly (§7). The shutter is the
signature, but it never stands between the shopper and the piece. Screen 1
already names the piece, shows it small, gives its price, and offers a
full-width button straight to it (STORYBOARD B0).

## 2. Three materials (and only these carry the frame)

| # | Material | Where | Fact that keeps it honest |
|---|---|---|---|
| 1 | **Rolling shutter, unpainted galvanised steel**, 75 mm corrugation pitch, matte zinc spangle, two shallow dents, worn bottom rail with two floor-lock hasps (no padlock) | K01 facade, K02 top-left edge | The standard Nepali shopfront, recognised in under a second without words |
| 2 | **Plaster wall**, hand-trowelled. *Concrete*: unpainted grey cement plaster. *Textile*: warm-white lime-wash. Matte, LRV 55–70, faint trowel arcs | Every interior key, every station wall | The shoot guide's "plain wall, window side-on" *is* this wall, so composites read as placed |
| 3 | **Worn sal wood** (Shorea robusta), dark oiled brown, edges rounded by hands | Door post (textile), counter, tailor's table, mudha frame, textile bay-B post | The common hardwood of Nepali shops; used for surfaces people touch, never for ornament |

Secondary, used sparingly: blackened iron or galvanised pipe rail (32 mm),
cement-and-marble-chip terrazzo, a precast drain slab at the kerb, a
plastered brick parapet. **No carving, no brass, no paint colour.**

## 3. Light

- **One key, always from frame-left.** In every key, frame-left is the shop
  opening or the west sky.
  - Exterior morning (K01): late October, 20 min after sunrise, sun ~8°
    elevation at azimuth ~105°. The camera faces south at a north-facing
    shop, so east is frame-left. The facade is in **open shade**, modelled
    by the bright eastern end of the street (lit left flanks on the
    corrugations). Low sun lies in strips on the paving, and kerb and drain
    shadows fall right.
  - Interior (K02–K07, K10): **north skylight through the open shutter**,
    grazing the east wall from the left at ~5,500 K. No direct sun on any
    station wall. This is a phone photo taken beside a window, which is the
    point.
  - Roof dusk (K08–K09): sun 3° above the western ridge, out of frame-left;
    no disc, no flare.
- Station walls sit in open shade, 1.5 stops below any sunlit patch.
  Garments never sit in hard sun, because their photos were not taken in it.
- **No drift.** Spec §11.10's ±3° drift is opted out: the key is the sun, and
  a drifting shadow over a baked backdrop would disagree with it.
- **Garment light side:** the shoot guide asks for the window on the
  garment's left. A wrong side warns and asks for a reshoot. **Never mirror**
  (CROSS_REVIEW ruling 4). Open-shade plaster is the most tolerant backdrop
  of any scenario, so a mismatched photo still reads acceptably here.

## 4. Camera

- Height 1.40–1.47 m on every eye-level key (a standing shopper). Always
  **level, with no tilt**, so verticals stay vertical; framing shifts by
  crop.
- Lenses (full-frame equiv., horizontal FOV of the square master): 28 mm
  (65°) for K01, K05 and the roof; 35 mm (54°) for K06, K07, K10; 50 mm (40°)
  for stations.
- Grammar: **hard cuts, short holds, one long rise.** Inside the shop every
  view change is a cut (0 frames), optionally followed by a 0.9 s 2%
  `settle`. The continuous moves are the shutter (camera locked, 0.30–0.40
  screen), the roof rise (camera +0.55 m), and the shutter coming down at the
  end.
- **What never moves:** the K01 camera; the geography (opening north, display
  wall east, door always frame-left inside); the light side; the empty bars
  and rails. Garments do not sway.

## 5. The two promises

- **Shopper:** *"This is a real shop I could walk into. The piece on the door
  and its price are on the first screen, VAT and COD included, and I can
  order now even if the shutter is down."*
- **Owner:** *"It is my shop, on my street, with my name on the board, a photo
  of my real front, and my real hours on the door, open on every phone after
  I've gone home."*

## 6. Why it sells (desire + trust, honestly)

- **Product first, then place.** Screen 1 now carries real product evidence:
  a 72 px cut-out of the door piece, its name and `NPR 4,850 · INCL. VAT`,
  and a full-width `Straight to the clothes` button. The shutter adds
  recognition ("a real shop") on top of a sale that is already on screen.
- **Trust from facts on the same screen.** The board shows her name; the
  band shows her street, `since {year}`, the clock-true status, and her COD
  and delivery terms. "Sold by {legal_name}" arrives before the footer (B6,
  B7). Her real shop-front photo sits on `/visit` and in B7. The picture
  claims a shop, and the text proves it.
- **Desire from the shopkeeper's pick.** In Nepali shops the best piece hangs
  at the door. B uses that real habit: one piece, soft north light on
  plaster, no tags, no piles.
- **Price justification (O4)** comes from calm plus specifics. The phone dock
  carries a value line (`Handloom khadi · Bhaktapur`), and the home walk
  includes one detail-strip cut (hem, stitch, label) before the index.
  Emptiness and named materials are what separate *her* shop from the stall
  next door.
- **What B does not do.** It does not make a garment into art (that is A). It
  makes buying feel *safe and near*. If the field test says shoppers want
  aspiration, that is a reason to choose A, not to add gold to B.

## 7. Why it is cheap to run (feasibility thesis)

- Both signature moments are **pure translations**, so T0 holds the entire
  story, not a degraded one.
- The first room (K01 → hero) needs **no 3D chunk at all**: the shutter is a
  plate transform, the garment is a DOM `<img>`, and the first shadow is a
  baked 8 KB plate. The 3D chunk loads after idle and is needed only for C1
  and live shadows.
- One clip (C1, roof rise, 3.0 s) as a T1/T2 upgrade at 540×1080 / 960×600
  **(ADR 0008)**. If missing or late, it falls back to the plate push.
- Gallery plates are reused across stations, so scene bytes don't grow with
  collection size.

| Budget **(ADR 0008)** | B (phone) | B (desktop) | Cap |
|---|---|---|---|
| T0 (before `load`, incl. hero cut-out) | 292 KB | 242 KB | 450 KB |
| First room (T1 / T2) | 442 KB | 374 KB | 1.5 MB |
| Heaviest later room (roof, with C1 + shop photo) | 962 KB | 930 KB | 1.5 MB |
| Whole home walk (T1 phone / T2 desktop) | 1,604 KB | 1,504 KB | 3.0 MB |

Arithmetic: BIBLE §6.

## 8. How it flexes

### Two archetype dressings (two keyframe sets, same keys and cameras)

| | **B / concrete** (streetwear) | **B / textile** (traditional, bridal) |
|---|---|---|
| Wall | Unpainted grey cement plaster, trowel arcs | Warm-white lime-wash over plaster |
| Door post | Plastered RCC column, chamfered | Square sal-wood post, 15 cm, oiled |
| Floor | Light grey terrazzo, 6 mm marble chips | Dark grey polished cement |
| Rail | Galvanised pipe, flat-bar brackets | Blackened iron pipe, forged brackets |
| Bay B prop (frame right) | Plastered RCC column, lit left face | **Square sal-wood post, 15 cm**, lit left face (replaces the empty pigeonholes, which read as "sold out") |
| Counter K07 | Waist-high sal counter on steel frame | Low *gaddi* (40 cm, gundri straw mat) with a low sal desk |
| Ceiling | One unlit fluorescent batten (K05) | Exposed timber joists |
| Display type | Tall condensed, lowercase allowed | Calligraphic-leaning serif, sentence case |
| Voice (cover default) | Clipped: `{street}, since {since}.` | Measured: `{Street}, since {since}.` |
| Voice (B2 caption, **clock-gated**) | open: `shutter's up.` · closed: `the real one opens at 10. this one's open.` | open: `Open since {openTime}.` · closed: `The shop on {street} opens at {openTime}. This one is open.` |

Any line that states the shop's status is generated from hours data and
shown only when it is true. None is free text.

Womenswear defaults to *textile* and formalwear to *concrete*
(`scene.dressing`). No code change either way.

### Any four tokens

Plates stay neutral (BIBLE §5 caps). Brand colour enters the world in four
places, all DOM or runtime:

1. The **signboard**: a DOM rectangle in `--ground` with a 1 px `--ink`
   frame and the brand name in `--ink`. It is never tinted, so it stays
   readable at night.
2. Night tint: `color-mix(in srgb, var(--ink) X%, transparent)` on exterior
   plates only, **capped at 25%**.
3. Festival: `--earth` at 6% on exterior plates only.
4. All commerce DOM and the `--veil` dock.

Optional, off by default, V2-gated: `scene.shutterPaint: "earth"`.

## 9. Who B is for (hard requirements, enforced by `validateWorld()`)

| Condition | Result |
|---|---|
| No active Branch with address, **or** no `hours[<branch code>]` | **Error: B unavailable.** The store uses A. The earlier "workshop opening" idea is **dropped**: it would be an undefined asset and a soft lie. |
| No `since` | Cover falls back to `{street}.` (no invented year) |
| `locations[code].frontage` ≠ `"shutter"` (mall unit, upper floor, kiosk) | **Warning.** Copy swaps: "Shutter down at 19:30" becomes `Closing at 19:30. The website stays open.`; the B0 status gains `{frontage label}`, e.g. `Level 2, Civil Mall`. The shop-front photo slot is strongly prompted |
| No `shopFrontPhoto` | Warning only; B7 and `/visit` show the card without the photo |
| `rooms.atelier.enabled` false | No "Cut and sewn in {city}" line anywhere, no Atelier room |

New data fields (none have editors yet; CROSS_REVIEW owner item 1):
`hours[<code>]` (now required), `since {ad, bs}`,
`locations[code].frontage`, `locations[code].shopFrontPhoto`,
`locations[code].landmark`, `contact.orderChannel`,
`delivery.{codZones, feeValley, etaValley}`, `scene.dressing`,
`scene.shutterPaint`, `coverLine`.

## 10. Top risks and mitigations

| # | Risk | Mitigation (testable) |
|---|---|---|
| R1 | Postcard Nepal | Hard negative list (PROMPTS §3); **one Nepali tell per frame**; reject, never crop |
| R2 | Clutter / bazaar reading (kills O4) | ≤ 3 non-architectural objects per frame; ≥ 60% plain surface; no tags, piles, rows of hangers or empty shelving |
| R3 | Composite looks pasted | Station wall = shoot-guide wall; wall shadow derived by the engine; floor never in the phone crop |
| R4 | The generated facade isn't her shop | Real `shopFrontPhoto` on `/visit` and in B7, captioned `The real one: {street}.`; `frontage` warnings (§9) |
| R5 | Evening first screen (bio-link peak, shop closed 19:30–10:00) looks dead | Tint capped at 25%; signboard is untinted DOM; the band leads with `ORDERS ANY TIME`; closed rise 0.30 screen; the door piece and its price are on screen 1 (STORYBOARD §1a) |
| R6 | Corrugation compresses badly in AVIF | Measure at V3; fallback is a 75% resolution shutter plate or a 1080×540 tile |
| R7 | Signboard DOM misregisters across crops | One anchor per crop; frontal, level camera, so the board is a true rectangle |
| R8 | "Too ordinary" for NPR 8,000+ bridal | Textile dressing, value line, detail cut in the home walk; then the field test decides. No ornament |
| R9 | A neighbour secret offends real neighbours | Off by default; owner opt-in only; friendly copy (BIBLE §4) |

## 11. T0 plate list (per dressing; phone 1080×2160, desktop 1600×1000)

| Plate | Key | Alpha | Load | Phone KB (est.) | Desktop KB (est.) |
|---|---|---|---|---|---|
| P1 facade (interior baked into the opening) | K01b | no | eager, LCP | 90 | 68 |
| P2 shutter | K01a | yes | eager | 40 | 30 |
| P3 door wall | K02 | no | preload after LCP | 70 | 52 |
| P4 bay A | K03 | no | prefetch on hero entry | 70 | 52 |
| P5 roof far | K09 split | no | lazy, at 70% of the rail section | 80 | 60 |
| P6 roof near | K09 split | yes | lazy, same | 45 | 33 |

Plus, before `load`: the hero cut-out (~80 KB) and its T0 baked shadow
(~8 KB). Route-only stills: K04 70, K05 85, K06 80, K07 75, K10 70 (phone
KB). Plate KB are estimates for low-detail plaster and sky; V3 measures.

## 12. Self-check before re-review (not a score)

- S1: screen 1 has the hero's cut-out, name, price with VAT, COD terms, and a
  full-width button to it.
- S2: hero at the first cut, 0.45 screen of scroll, or one tap.
- S3: hero → WhatsApp 3.3 s after the garment appears (scroll path) or 2.8 s
  (button path); 6.8 s / 6.2 s after navigation including LCP, JS and
  hydration. Worst case 7.9 s (STORYBOARD §4).
- O4: value line on the phone dock, plus one detail cut. Still the weakest
  item for bridal; field test.
- L3: hook at y 44, image box 44–598, never under the bar.
