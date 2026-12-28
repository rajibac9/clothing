# A-gallery "The Gallery": Generation Prompts (V0, revision 1)

> **Do not run these yet.** Generation needs:
> - V0 passed;
> - a row in `story/APPROVALS.md`;
> - commercial terms for the tool recorded in `research/` (OPEN_QUESTIONS Q2).
>
> The V2 subset is K01, K04 and K06, **A-dark first**.

The prompts are tool-neutral prose. Adapt syntax per tool, never content.

---

## 1. How to use

1. Build each prompt as **G + F (DARK or BONE) + K (P or L)**. Attach **N** plus the keyframe's extra negatives. Where a keyframe *asks* for an object that N excludes (for example K10's nail), remove that one word from N for that keyframe and record it in the sidecar.
2. Generate P (9:16) and L (16:9) **separately**.
   - K02 is generated in L only.
   - Phone T1 uses K05, K07 and K09 as plate-push sources, so their P versions also need an alpha foreground layer (door frame or reveal), separated at V3.
3. Save as `story/keyframes/A-gallery-<dark|bone>/Kxx-<P|L>-vN.png`, with a sidecar `.md` holding:
   - prompt, negative, seed;
   - tool, model and version;
   - date and operator;
   - any per-keyframe N edits.
4. Every still passes §8 before any human sees it. Failed frames are deleted.
5. Clips (V4+) use approved stills as first and last frames, plus the §6 motion line.

## 2. Consistency rules

| Rule | Value |
|---|---|
| Lens | 40 mm full-frame equivalent, rectilinear, f/8, deep focus |
| Camera | 1.30 m, level, verticals vertical |
| Light | One source: low morning sun from the **left**, 24° high, raking; shadows to the **right**. Daylight 5,200 K with cool shade. |
| Light visibility | Only on surfaces: no beams in the air, haze or dust |
| Palette | Neutral lime-white to charcoal, very low chroma. Brick only where named. |
| Population | Nobody, and nothing for sale. Plinths, benches and counters bare unless named. Props (tea glass, diyas, marigold) are **never generated**; code places photographed ones. |
| Finish | Documentary architectural photograph. **Clean, low-noise capture.** Grain is added at encode time (§7), never in the prompt. No HDR, no sharpening halos. |

## 3. G: global prefix

> Documentary architectural photograph of an empty interior in an old brick house in Patan, Nepal, converted into a quiet exhibition space. Walls and floor are hand-troweled lime plaster with soft visible trowel arcs. 40 mm lens, camera 1.30 m high, perfectly level, vertical lines vertical, f/8, deep focus. A single low morning sun enters from the left, 24 degrees high, raking across the plaster to reveal its texture. Long soft shadows fall to the right. The room is silent, unoccupied and bare. Natural colour, neutral white balance 5200 K, low saturation, clean low-noise image, no post-processing look.

## 4. F: finish blocks

**F-DARK (formalwear)**
> The lime plaster is pigmented a deep charcoal-umber, dark and matte, bright only where the sun lands. Shadows fall to near-black. Timber is old sal wood oiled almost black. Exposed brick is soot-darkened. Sunlight edges are crisp, from direct sun, with about four stops between sun and shade. The plinth is natural pale lime, clearly lighter than the walls.

**F-BONE (womenswear)**
> The lime plaster is natural off-white, bone and chalk tones. Shade is a soft warm grey, never black. Timber is sal limed to a pale grey-blond. Brick is almost hidden under faded limewash. Sunlight passes through thin unbleached cotton out of view, so edges are soft, with about two stops of contrast. The plinth is the same pale lime, slightly brighter than the wall.

## 5. K: keyframe prompts

Fractions are measured from the top-left of the frame (x across, y down). The station plinth is the same everywhere: **60 cm wide, 20 cm deep, 91 cm tall, flush against the back wall** (Bible §4.1).

### K01: Foyer hero (station)

- **P:**
  > Frontal view of a plain lime-plaster back wall, square to the camera, 1.82 m away. A rectangular lime plinth, 60 cm wide, 20 cm deep and 91 cm tall, stands flush against the wall in the exact horizontal centre. Its front top edge is a crisp horizontal line at 77% of the frame height, and its top surface shows as a thin band just above it. Sunlight from a tall window out of view to the left falls as one large even field across the whole frame width, from 2% to 77% of the height. The wall above the plinth is smooth and completely empty: no fixtures, hooks, nails, marks or rails.
- **L:**
  > The same wall, 2.78 m away. The plinth stands against it at 62% of the frame width, its front top edge at 75% of the height. A tall slanted field of sunlight from a window out of view to the left covers x 36–90%. Left of it the wall is in shade. At the very left edge (0–3%), the deep 60 cm brick reveal of that window, with a **bare** deep sill. In the shade at x 30–37%, a low closed sal-plank door, 80 × 170 cm, under a heavy sal lintel. The floor is just below the frame.

### K02: Foyer corner (L only)

> Inside a lime-plaster room 6 m wide and 5.4 m tall, the camera turned 25 degrees to the right, looking at the right end of the back wall. A tall opening 1.6 m wide and 3.2 m high, with a 60 cm plastered reveal and a dark sal lintel 15 cm thick. Beyond, a dim corridor in soft daylight. Left of the opening stands a low **empty** sal bench, 1.2 m long. The edge of a large field of window sunlight falls on the back wall at frame left. Lime floor. The opening at x 62%, the bench at x 35–55%.

- **Extra negatives:** cup, glass, food, cushion, bag.

### K03: Hall passage (P and L)

> Looking straight down a long corridor 4.2 m wide, 4.2 m tall and 22 m long, all lime plaster. A continuous band of high clerestory windows on the left wall throws a row of slanted bright rectangles across the floor and up the right wall. The right wall has deep plastered piers every 3.6 m, seen edge-on as a rhythm of vertical edges receding into depth. The recesses between them are hidden by the angle. At the far end, a small low dark doorway. One-point perspective, vanishing point centred, slightly below mid-height.

- **Extra negatives:** frames on walls, benches, signage, rope barriers, spotlights, track lighting.

### K04: Gallery bay (station, reused)

- **P:**
  > Frontal view of a lime-plaster wall at the back of a shallow recess, square to the camera, 1.82 m away. The recess's side walls are out of view. A 60 × 20 × 91 cm lime plinth stands flush against the wall in the exact horizontal centre, its front top edge at 77% of the frame height. Sunlight from a tall narrow window out of view to the left lays one vertical band of light on the wall, wider than the frame, filling the full width from 3% to 78% of the height. The wall above the plinth is bare and empty.
- **L:**
  > The same wall, 2.78 m away, the plinth at x 62% with its front top edge at 75%. The light band covers x 40–84%, with soft edges falling into cool shade on both sides.
- **Extra negatives:** window in frame, picture rail, wall hooks, wall text, any object on the plinth.

### K05: Hall end (P and L; P also yields an alpha door-frame layer for the T1 push)

> The end of the long lime corridor, 3.5 m from its end wall. The camera is centred, looking straight at a low narrow doorway, 90 cm wide and 2.1 m high, in a dark sal frame. The room beyond is unlit (black in DARK, deep taupe in BONE). Clerestory light from the left lands as slanted rectangles on the floor and the right wall. Symmetrical, still.

### K06: Plinth room (station)

- **P:**
  > Frontal view of the back wall of a small tall room, 3.6 m square and 4.8 m tall, 1.82 m away. A single high slot window near the ceiling, out of view to the left, lays one trapezoid pool of sunlight on the back wall. The pool fills the full frame width from 2% to 77% of the height. Everything outside it falls quickly into deep shade, darkest in the top corners. A 60 × 20 × 91 cm pale lime plinth stands flush against the wall, centred, its front top edge at 77% of the frame height, lit along its top edge.
- **L:**
  > The same room, 2.78 m away. The pool covers x 42–82%, with the plinth at x 62%. The rest falls to shade.
- **Extra negatives:** spotlight fixture, visible lamp, beam in the air, ceiling.

### K07: Atelier table (generated once per finish; shown only where a store sets `rooms.atelier.enabled`; P and L)

> Standing at the near end of a long heavy cutting table, 3.6 m long and 1.0 m wide, with a solid sal top 92 cm high, looking along its length. A long horizontal ribbon window in the left wall, out of view, rakes sunlight across the table top from the left. On the table, spaced apart:
> - a roll of plain brown kraft paper, half unrolled, marked only with faint pencil lines;
> - a coiled steel tape measure;
> - a flat cake of white tailor's chalk;
> - closed heavy black shears.
>
> Each casts a shadow to the right. Lime walls. P: the table runs from the bottom up to y 55%. L: the table on the left two-thirds.

- **Extra negatives:** fabric, cloth, thread spools, sewing machine, pins, pattern pieces with writing, numbers, dress form.

### K08: Counter (P and L)

> A plain sal counter, 2.4 m long and 95 cm high, seen square-on from 2.2 m. On its top: one closed cloth-bound ledger with a blank cover, one plain steel tumbler, and **clear empty space at the left third** for a prop placed later. Behind, a closed sal-plank door in a lime wall, with a thin vertical line of daylight along its left edge. Window light from the left crosses the counter top. The shadows of the ledger and tumbler fall right.

- **Extra negatives:** tea, cup, glass, cash register, card machine, phone, receipts, bell, brass, plants, writing.

### K09: Lane (P and L; P also yields an alpha reveal layer for the T1 push)

> A quiet narrow lane in old Patan in early morning, 3 m wide. The camera stands 5 m from a three-storey facade of old brick under faded limewash, square-on. A plain dark sal door frame, 1.1 m wide and 2.2 m high, stands open onto a dim lime interior with a sliver of sunlit wall. One worn stone step. Low sun from the left rakes along the facade: each brick edge throws a small shadow right, and the reveal casts a long shadow right. The lintel is plain and bare. Empty lane, clean stone paving.
>
> P: the door centred. L: the door at x 55%, a neighbouring plain facade at left.

- **Extra negatives:** people, motorbikes, scooters, cars, overhead wires, shop signs, shutters, posters, prayer flags, garlands, flowers, pigeons, carved windows, tourists.

### K10: Back Room (P and L)

> A tiny whitewashed lime room, 2.4 × 3 m, seen from its doorway. A small square window on the left wall throws one square of sunlight onto the floor. One plain sal wooden chair at the back wall. Above it, one bare iron nail in the wall. Nothing else.

- **N edit:** remove "nail" from N.
- **Extra negatives:** anything hanging from the nail, cushions, bed, shelves.

## 6. Clip motion lines (V4+)

| Clip | Aspects | Motion line (append to G + F) |
|---|---|---|
| C1 K02→K03 | L only | Slow steady dolly forward through the opening into the corridor, rotating smoothly from 25° right to straight ahead. Ease in and out. Constant height, no shake, light unchanged. |
| C2 K03→K04 | P and L | Slow dolly 2 m down the corridor, then a smooth 90° arc right into one recess, settling square to its back wall with a long ease out. The plinth enters the view only near the end. |
| C3 K05→K06 | P (T2 only), L | Slow push straight through the low doorway, settling square to the lit back wall |
| C4 K07→K08 | P (T2 only), L | Slow lateral glide right along the table while panning 30° right, settling on the counter |
| C5 K09→K01 | P (T2 only), L | Slow walk up the lane, through the open door, across the room, settling square to the bare plinth |

Reject any clip that drifts the light, changes the architecture, adds or removes objects, or shows anything on a plinth.

## 7. Grain and AVIF cost (the feasibility review's L4 fix)

- **The source frame has no grain.** The prompt asks for a clean image. If the tool adds grain anyway, denoise before encoding.
- **Grain is synthesised at decode.** Encode with AV1 film-grain synthesis: the encoder denoises and stores a small grain table, so grain costs ≈ 0 bytes instead of inflating every frame.
- **V3 measures, on the reference phone:**
  - (a) KB per still and per motion frame, with and without grain synthesis;
  - (b) whether Chrome on Android actually renders the synthesised grain in AVIF;
  - (c) visible banding in dark lime.
- **If (b) fails, ship clean plates without grain.** If banding then shows in A-dark, raise the encode quality on the 3 station stills only (budget headroom: Bible §9). Never post-blur.

## 8. N: negative prompt (every generation)

> clothing, garment, shirt, dress, kurta, sari, jacket, coat, trousers, scarf, shawl, fabric, cloth, textile, draped cloth, folded clothes, clothes rack, clothing rail, hanger, coat hanger, wall hook, peg, nail, mannequin, dress form, bust, torso, person, people, figure, silhouette, face, hand, body, reflection of a person, shoes, sandals, bags, jewellery, accessories, products, merchandise, price tag, shop display, boutique, showroom, retail shelving, shopping bag, sculpture, artwork, painting, picture frame, poster, sign, signage, text, letters, numbers, writing, logo, watermark, brand name, vase, flowers, garland, potted plant, candle, oil lamp, lamp, spotlight, track lighting, LED strip, neon, glow, bloom, lens flare, light rays, god rays, volumetric light, haze, fog, dust in the air, bokeh, vignette, chromatic aberration, film grain, noise, HDR, oversaturated, teal and orange grade, gold, brass, gilded, chrome, glass blur, gradient sky, CGI, 3D render, illustration, painting style, cartoon, warped lines, tilted verticals, fisheye, second light source, light from the right, shadows falling left

(Revision 1: "hook with anything on it" was replaced by plain "wall hook, peg, nail": no hook of any kind belongs in a frame. "Film grain" and "noise" were added.)

## 9. Acceptance checklist (every still, before a human sees it)

1. **No garment-like object.** Two people check independently at 100% zoom. Any cloth, hanger, hook or human form means delete.
2. **Light from the left.** Cast shadows point right (±20°), with one light direction only.
3. **Station geometry** (K01, K04, K06), against Bible §4.1:
   - plinth front top edge within ±1.5% of y 0.767 (P) or 0.752 (L);
   - plinth centre within ±1.5% of x 0.50 (P) or 0.62 (L);
   - verticals within ±0.5°.
4. **Lit field.**
   - QA script: luma range ≤ 8% inside the garment box. P: x 0.04–0.96, y 0.056–0.767. L: within the station's `desktopMaxWidth` around x 0.62.
   - No light edge crosses the box.
5. **Chroma.** Interior mean chroma ≤ 6 (LCh). Brick only in K01-L (window reveal) and K09.
6. **Nothing readable.** No text, numbers or logos. The ledger is blank.
7. **Not stock.** Shown the frame alone, "What does this shop sell?" must get "can't tell".
8. **Bytes** (ADR 0008 targets):
   - station P stills ≤ 70 KB, others ≤ 90 KB;
   - L stills ≤ 90–100 KB;
   - motion frames ≈ 33 KB at 540 × 1080 / 960 × 600.
   - Over budget by > 25%: report it to ADR 0008, don't silently lower quality.
9. **Composite check (V2, A-dark first).** Composite 3 real cut-outs as DOM `<img>` (shirt, long kurta, boxy tee in station pose) with the derived shadows. Two of three reviewers must say "placed, not pasted".
   - Otherwise adjust the room's exposure or contrast (at most 2 revisions).
   - **Never touch the garment.**
