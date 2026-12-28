# B: The Shutter. Generation prompts (V0 rev 1.2, paper)

> Rev 1 changes:
> - K01 uses 28 mm.
> - K02 now reads "a small shop", so the prompt no longer invites garments.
> - Textile K04 uses a sal post instead of empty pigeonholes.
> - K08 is derived from the K09 split (no "same seed").
> - The K09 composition is constrained for a clean split.
> - C1 exports at ADR 0008 sizes.

> Rev 1.2 changes (BIBLE §10, approved 2026-12-20):
> - **Textile K01a/K01b:** wooden plank folding doors (*dailo* **[NR]**)
>   replace the zinc shutter. The leaves fold **inward** and stack against
>   the inside of the jambs, so K01b still differs from K01a only inside the
>   opening rectangle (registration unchanged).
> - **Textile K02:** the folded door leaf replaces the shutter rail at the
>   frame edge (the draft missed this; without it K02 contradicts K01).
> - **K02–K04 light clause per dressing** (§2).
> - **K06** joins the home walk for atelier stores: new acceptance row (§5).

> Environment only. **Nothing here may be run** until the Bible is approved in
> `story/APPROVALS.md` and G1b passes (ADR 0014). Tool (Q2, ADR 0015): Google
> Gemini platform, `gemini-3-pro-image` (2K, 1:1) for keys and
> `veo-3.1-generate-001` (first + last frame) for C1; K01b is built with
> `scripts/register-inpaint.mjs`; keep each unmodified original. Prompts stay
> tool-agnostic. Each output
> gets a sidecar `story/keyframes/B-shutter/<dressing>/Kxx-vN.md` with: tool,
> model + version, seed, full prompt, negative prompt, edits/inpaints,
> upscaler, date, and who generated it.

---

## 1. Consistency rules (apply to every key, both dressings)

1. **Format:** square 1:1 master, ≥ 2048 px. Upscale ×2 with a
   non-generative upscaler (Lanczos + unsharp 0.4 px). Then crop with the
   BIBLE §2 windows. Never outpaint to change aspect.
2. **Lens and height exactly as the key states.** Camera level, verticals
   parallel (reject > 0.5° convergence). No dutch angle, no fisheye.
3. **One light from frame-LEFT.** Shadows fall RIGHT. Reject any frame with a
   second visible source, a lit lamp, or a shadow pointing left.
4. **Palette caps (BIBLE §5):** interior saturation ≤ 12%, sky/valley ≤ 25%,
   station-wall L* 62–78, warm-neutral (b* +2…+6). Check in a colour picker on
   five sampled points per frame and log them in the sidecar.
5. **Empty and waiting:** bars and rails carry **no hangers and nothing
   hanging**. No object may be readable as stock.
6. **One Nepali tell per frame** (named per key below). If a generator adds a
   second, regenerate. Do not crop it out.
7. **Registration:**
   - K01b is an **inpaint of approved K01a** (opening rectangle only), so P1
     and P2 align to the pixel.
   - **K08 is not generated.** "Same seed, lower camera" does not register.
     K09 is split into **P6 near** (parapet + pot, alpha cut along the
     parapet cap and the pot/plant silhouette, 2 px feather) and **P5 far**
     (everything else). Fill only the strip behind the parapet that the split
     exposes, from K09's own pixels above it. Author P6 40% taller by cloning the parapet's plain inner face downward. K08 = P5 shifted up 1.5% and P6
     shifted up 31% of master height (BIBLE §2 K08 arithmetic). A lower camera only *adds* occlusion, so no holes open.
   - C1 is generated image-to-video with **first frame = derived K08 and
     last frame = K09**, both fixed. If the result drifts, the engine's plate
     push replaces it.
   - Rev 0's K09 prompt is extended (below) so that the split is clean.
8. **Dressing clause:** every prompt has one `{DRESSING}` slot. Fill it from §2
   and change nothing else between the concrete and textile runs, **except**
   (rev 1.2): the `{LIGHT}` slot in K02–K04 (§2), and the textile
   replacements written under K01a, K01b and K02.

**Shared prefix** (prepended to every key):

> Architectural photograph, square format, photorealistic, natural light only,
> shot on a full-frame camera, sharp throughout, perfectly level camera,
> vertical lines parallel. A single light source from the LEFT side of the
> frame; all shadows fall to the RIGHT. Quiet, desaturated, warm-neutral
> palette of grey cement, off-white plaster, unpainted galvanised steel and
> worn dark wood. Matte surfaces, clean and swept, completely empty of people.
> Medium contrast, no clipped highlights, no crushed shadows.

## 2. Dressing clauses

- **`{DRESSING}` concrete:** walls of unpainted grey cement plaster with faint
  hand-trowel arcs; light grey terrazzo floor with small white marble chips;
  galvanised steel pipe on flat-bar brackets; plastered square concrete
  columns with chamfered edges.
- **`{DRESSING}` textile:** walls of warm-white lime-wash over plaster with
  soft trowel arcs; dark grey polished cement floor; blackened iron pipe on
  small forged brackets; square oiled sal-wood posts and joists, dark brown,
  edges rounded by use, no carving.

- **`{LIGHT}` concrete (K02–K04):** a hard skylight edge; crisp, short
  shadows; grazing 15–20°.
- **`{LIGHT}` textile (K02–K04):** skylight diffused through a plain cotton
  blind; soft, long-edged shadows; grazing 25°; about 0.3 stop dimmer than
  concrete. Always from the left.

## 3. Negative prompt (every key)

> clothing, garment, shirt, t-shirt, jacket, dress, kurta, saree, sari,
> shawl, scarf, fabric, textile, cloth, folded fabric, bolts of fabric, roll
> of cloth, curtain, drape, towel, laundry, clothesline, hanger, coat hanger,
> empty hangers, mannequin, dress form, bust, shoes, bag, person, people,
> human, child, hands, body, silhouette, shadow of a person, reflection,
> mirror, animal, dog, cat, cow, pigeon, bird, vehicle, motorbike, scooter,
> car, bicycle, rickshaw, text, letters, words, numbers, writing, devanagari
> script, signage lettering, logo, brand name, sticker, poster, calendar,
> price tag, barcode, receipt, graffiti, prayer flags, temple, stupa, pagoda,
> Buddha eyes, deity, shrine, carved wooden window, Newari lattice, snow
> mountains, Himalaya, marigold, garland, flowers, diyo, oil lamp, candle,
> string lights, fairy lights, lit lamp, neon, glow, bloom, light leak, lens
> flare, sun disc, god rays, volumetric beams, bokeh, tilt-shift, fisheye,
> wide-angle distortion, dutch angle, HDR, oversaturated, teal and orange,
> cinematic grade, vignette, heavy film grain, gold, brass, copper,
> champagne, chrome, gloss, wet floor, puddles, rain, fog, smoke, dust motes,
> clutter, cardboard boxes, plastic bags, overhead wires, tangled cables,
> electricity pole, air conditioner, satellite dish, solar heater, rebar,
> scaffolding, potted plants, 3D render, CGI, illustration, painting, stock
> photo, watermark

Key-specific exceptions are stated in that key's prompt (K08/K09 allow one
clay pot with tulsi).

## 4. Per-key prompts (append after the shared prefix)

### K01a: shopfront, shutter down (→ P2 source and P1 base). Tell: *the shutter*
> Frontal elevation of one small shopfront on the ground floor of a plain
> four-storey reinforced-concrete building in Kathmandu, seen squarely from
> across a five-metre street. 28 mm lens, camera 7 m from the facade, 1.45 m
> high, level (wide enough that the paving in front and the first-floor
> balcony above are both in frame). Centred: one closed rolling shutter of unpainted galvanised steel,
> 2.4 m wide and 2.6 m high, 75 mm horizontal corrugations, matte zinc
> spangle, two shallow dents, a worn bottom rail with two floor-lock hasps
> and no padlock. Above it, a 25 cm steel shutter box. Above that, a blank
> flat off-white enamel signboard, 2.4 by 0.5 m, with no letters at all.
> Above, the edge of the first-floor slab and the plain underside of a
> cantilevered balcony. Plastered concrete piers 40 cm wide either side. At
> the far left and far right edges, parts of the neighbouring shops' closed
> shutters, same type, different wear. Foreground: smooth grey paving and a
> precast concrete drain slab along the kerb. Late October, twenty minutes
> after sunrise, clear sky. The facade is in open shade, modelled softly by
> the bright sky at the left end of the street, so the corrugations show lit
> left flanks. Low sun lies in long strips across the paving from the left.
> The kerb and drain slab cast long soft shadows to the right. {DRESSING}
> applied to the piers and paving only.

**Textile replaces the shutter sentences** (from "Centred:" to "shutter box.")
with:
> Centred: one closed pair of old wooden plank doors, 2.4 m wide and 2.6 m
> high, vertical sal-wood planks 15 cm wide, one straight vertical centre
> seam, a plain iron hasp at the seam with no padlock, edges worn pale by
> hands. Above it, a plain sal-wood lintel 20 cm deep.

### K01b: same, shutter up (→ P1). Inpaint of K01a, opening rectangle only
> The same shopfront with the rolling shutter fully raised into its box.
> Through the 2.4 by 2.6 m opening: the interior of a small, empty shop,
> darker than the street by about two stops. A plain back wall 6 m away, the
> end of a dark sal-wood counter at the lower right, a strip of floor.
> Nothing on the walls. Light from the street enters from the left and fades
> into the room. {DRESSING} inside.

**Textile** replaces the first sentence with: "The same shopfront with both
plank door leaves folded inward and stacked flat against the inside of the
jambs, still inside the opening." (The leaves must not cover the piers or the
lintel: inpaint the opening rectangle only.)

### K02: the door bar (→ P3, station `door`). Tell: *the rolled shutter rail at the edge*
> Interior of a small shop in Kathmandu, early morning. 50 mm lens,
> camera 2.2 m from a plain plastered side wall, 1.45 m high, facing the wall
> squarely. On the wall at 2.05 m: one short horizontal iron bar, 40 cm long
> and 32 mm thick, held 6 cm off the wall by two small brackets, empty. At the
> far left edge of the frame, the inner edge of the shop's front opening: a
> plastered pier edge catching daylight, and at the top-left the bottom rail
> of a rolled-up galvanised shutter. Daylight enters only through that
> opening on the left and grazes along the wall. The left of the wall is
> brightest and falls off one stop towards the right. Trowel marks show in
> the raking light. No direct sun on the wall. Plain wall fills at least
> two-thirds of the frame. {LIGHT} {DRESSING}

**Textile** replaces "and at the top-left the bottom rail of a rolled-up
galvanised shutter" with "and at the far-left edge the edge of a folded-back
wooden plank door leaf, standing flat against the jamb". Tell: *the folded
door leaf*.

### K03: bay A (→ P4, station `rail-a`). Tell: *none needed; the rail is the subject*
> Same shop, further along the same side wall. 50 mm lens, camera 2.2 m from
> the wall, 1.45 m high, facing it squarely. A horizontal pipe rail 1.0 m
> long at 2.05 m height on two wall brackets, 6 cm off the wall, completely
> empty, no hangers. Lower wall: a slightly darker dado band up to 0.9 m.
> Daylight from an opening out of frame to the left grazes along the wall at
> a low angle. Soft falloff to the right, a little dimmer than near the door.
> Plain wall fills at least two-thirds of the frame. {LIGHT} {DRESSING}

### K04: bay B (station `rail-b`). Tell: *none*
> Same wall, the bay just before a structural column. 50 mm lens, camera
> 2.2 m from the wall, 1.45 m high, facing it squarely. The same empty pipe
> rail at 2.05 m, no hangers. At the right of the frame, concrete: a square
> plastered column projecting 20 cm from the wall, its left face catching the
> grazing daylight from the left as the brightest vertical in the frame.
> Textile: in place of the column, a square oiled sal-wood post, 15 cm,
> floor to ceiling, its left face catching the light, no carving. The wall
> behind the rail stays plain. No shelves. Overall about 0.7
> stop darker than K02. {LIGHT} {DRESSING}

### K05: the rail, wide (Gallery entry). Tell: *the terrazzo or polished floor*
> Interior of a narrow empty shop 3.2 m wide and 6 m deep, seen from the
> front corner just inside the open shutter. 28 mm lens, 1.45 m high, looking
> diagonally to the far back corner. The long side wall on the left recedes
> into the room, with one empty horizontal pipe rail along it and a short
> empty bar near the front. Back wall plain, the end of a sal-wood counter.
> Concrete: one unlit fluorescent batten on the ceiling. Textile: exposed dark
> timber joists. Daylight from the opening behind-left of the camera washes
> along the side wall and fades towards the back. {DRESSING}

### K06: the tailor's table (Atelier). Tell: *the mudha stool*
> Back half of the same shop. 35 mm lens, camera 2.2 m from the side wall,
> 1.40 m high, facing it. Against the wall: a sal-wood table 1.2 by 0.6 m
> holding a black cast-iron treadle sewing machine with no decals or
> lettering, its iron treadle stand below. On the table: a wooden yardstick,
> one piece of tailor's chalk, steel scissors. The table's right half is
> bare. In front of the table: a round woven cane *mudha* stool. Daylight
> from far to the left is softer and dimmer, one stop below K02, with long
> shadows to the right. Nothing on the wall. {DRESSING}

### K07: the counter. Tell: *jute twine / gundri mat*
> The back of the same shop. 35 mm lens, 1.40 m high, three-quarter view.
> Concrete: a waist-high sal-wood counter on a dark steel frame, top worn
> smooth, receding to the right. Textile: a low timber platform 40 cm high
> covered with a plain gundri straw mat, and on it a low sal-wood writing
> desk. On the counter or desk: a roll of brown kraft paper on a plain steel
> dispenser and one ball of jute twine. Nothing else. Faint daylight from
> far frame-left, a long highlight along the counter edge. Plain wall
> behind. {DRESSING}

### K09: roof, high, dusk (→ P5 far + P6 near; generate first). Tell: *two black water tanks*
> Flat concrete rooftop of a house in the Kathmandu valley at dusk. 28 mm
> lens, camera 1.75 m high, 1.4 m behind a plastered brick parapet 1.0 m
> high with a cement cap, facing north, level. On the parapet cap at the
> right third: one unglazed terracotta pot with a small tulsi plant (the
> only plant). Beyond and below: flat roofs of neighbouring houses at three
> heights, plain parapets, two black plastic water tanks, then the valley
> floor softened by dust haze, then a low forested ridge 10–15 km away in
> blue-grey, and a pale, clear, cloudless sky. The sun is three degrees
> above the horizon, out of frame to the LEFT: warm low light grazes the
> parapet cap and the left faces of the rooftops, and long shadows fall to
> the right. No sun disc, no flare, no lit windows. Sky occupies the upper
> 45%. **The parapet cap is one clean, straight, unbroken horizontal edge
> across the whole frame at about 8% from the bottom (it follows from 1.75 m camera, 1.0 m parapet, 1.4 m away). The pot stands clear of
> the frame edges and of the tanks behind it, with sky or haze, not
> rooftops, directly behind the plant**, so the near/far split needs no
> guessing. {DRESSING} applied to the parapet only.

### K08: roof, low (C1 first frame). **Derived, not generated**
Build from the approved K09 split (rule 7): P5 up 1.5%, P6 (extended) up 31% of master height.
Composite and export as the fixed first frame for C1. Check: the parapet
cap now sits ~39% from the bottom, and only the ridge and sky show above it.
This frame is also the T0/T1 plate push's start pose, so all tiers share one
start.

### C1: clip K08 → K09 (T1/T2 only; V4 test clip)
> Camera pedestals straight up 0.55 m over 3.0 s at constant speed. No tilt,
> no pan, no zoom, no change in light. Nothing in the scene moves: no birds,
> no plant sway, no haze drift. First frame and last frame are supplied and
> must be matched exactly. 24 fps.

Export at **540×1080 (phone) and 960×600 (desktop) (ADR 0008)**, AVIF.
Reject if frame 72 differs from K09 by more than the loop-diff threshold, or
if the parapet edge wobbles more than 2 px between frames. Fallback: plate
push.

### K10: the godown (Back Room). Tell: *the steel almirah*
> A low mezzanine storeroom above the shop, ceiling 2.0 m. 35 mm lens,
> 1.35 m high. A grey steel almirah with doors closed and no logo, and
> beside it empty grey slotted-angle shelving, every shelf bare. Plaster
> walls. A small high window at the left lets in one soft patch of daylight
> that falls on the floor and lower wall, shadows to the right. No dust in
> the air. {DRESSING}

## 5. Acceptance per generated frame (reviewer checklist)

| Check | Pass |
|---|---|
| Garment, fabric, hanger or anything readable as stock | none (L1). One fail = reject the frame |
| Text, letters, logo anywhere, including the signboard and machine | none |
| Light side | key from frame-left; every cast shadow trends right |
| Verticals | parallel within 0.5° |
| Palette | 5 sampled points within BIBLE §5 caps, logged |
| Nepali tells | exactly the one named for the key |
| Plain surface | ≥ 60% of frame (wall, shutter, sky) |
| Station keys (K02–K04) | a real phone photo of a garment on a white wall, cut out and composited at the station, **does not look pasted** at 390×780 and 1440×900 (V2 test, two room revisions maximum, then change the room's light, never the garment) |
| Registration | K01b differs from K01a only inside the opening; K08 is derived from the K09 split; C1 first and last frames match K08 and K09 |
| Split (K09) | P6 alpha follows the parapet cap and pot within 2 px; no tank or rooftop pixels in P6 |
| K06 on the shopping path (rev 1.2) | nothing on or near the table reads as a garment, cloth bolt or work for sale; the table's right half stays bare; at 390×780 a shopper test reads it as "where it's made", not "what's for sale" |
| Textile threshold (rev 1.2) | the plank doors read as a closed shop at 21:00 tint (25%) on the reference phone; the centre seam is one clean vertical |
| Phone crop (K02–K04) | window y 0.077–0.837 puts the bar at 0.0564 of the crop height (y 44 at 390×780), measured on the exported plate |
