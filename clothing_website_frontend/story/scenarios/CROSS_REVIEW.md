# Cross-scenario findings (V0)

Issues both scenarios share. They belong to the engine, the shoot guide or
the backend data map, not to one scenario. Fix these once.

## From the owner review

1. **Missing editors (OPEN_QUESTIONS Q5).** Each scenario's best owner feature relies on a field with no admin editor. New fields not yet in `docs/BACKEND_INTEGRATION.md` §6: `story`, `storyVariant`, `scene.dressing`, `shutterPaint`, `coverLine`, `footerLine`, `home.pick` (with a set-on date), `since`, `rooms.atelier.enabled`, shop-front photo, COD/delivery zones, return days. Until the editors exist, "≤ 3 days" means *we onboard you*, not self-serve.
2. **The shoot guide is behind both scenarios.** It must say "window on your **left**" and "hanger hook inside the frame". It must also forbid fixing the light side by mirroring the photo, because mirroring flips plackets, logos and text. The bilingual card with our own example photos doesn't exist yet.
3. **No minimum-photo path.** Define what a piece with only one front photo produces (no detail stills, no turntable).
4. **The owner can't see feedback.** Halo flags, "turn the garment", "sleeves down" and the no-hanger fallback need an admin preview. The cut-out pipeline (spec §17.2) isn't built.
5. **Facts must be data, not copy.** Returns, COD coverage and "made here" claims come from owner data or are left out.
6. **One building for every store.** An optional real shop-front photo slot is the cheapest fix for O1 and O6 in both.

## From the shopper review

1. **The load maths leaves out JS and hydration.** Both scenarios are ≈ 0.3–1.0 s slower than claimed. V1 measures on a real mid-range Android, not Lighthouse simulation.
2. **COD scope, delivery fee and ETA belong next to the price.** It is the first question from a shopper outside the Valley. These come from owner data.
3. **Order channel is owner data, not hard-coded WhatsApp.** Viber stayed up through the Sept 2025 ban (blueprint Part 1). The `wa.me` hand-off from TikTok, Instagram and Facebook in-app browsers on Android is **unverified**; V1 must test it.
4. **No video near the first screen** for a persona who "distrusts anything that isn't a video". V1 tests a tap-to-play owner clip just below the buy screen.
5. **Native Nepali review needed for:** कटाइ, "खुकुलो काट", "हाते तानको कपास", "140 ग्राम" (GSM is jargon), "लुगामा बत्ती बलिरहन्छ", झोला vs Bag, सार्नुहोस्, डेलिभरीमा भुक्तानी, "भ्याटसहित" vs "भ्याट सहित", रु vs NPR.
6. **Numerals:** Latin digits for price, size and stock in both languages (a single rule for both scenarios).

## From the feasibility review (engine requirements serving both)

### Rulings

1. **What counts toward which budget.**
   - **T0 ≤ 450 KB:** everything fetched before `load` with no interaction (plates, shadow plates, the hero cut-out); in no-JS terms, every image without `loading=lazy`.
   - **Home scene ≤ 1.5 MB:** counts every cut-out.
   - **Enhancement bytes:** rejected as written. They are allowed only on T2, after idle, within the room's remaining headroom, and only if V4 shows a visible gain.
   - **What "home" means is undecided.** Strictly all bytes on `/`: A fails (5.2 MB), B passes. Per room: both pass. This needs a founder decision; see ADR 0008 (proposed).
2. **Memory.** The +15 MB heap gate catches JS leaks. Decoded ImageBitmaps and GPU textures live outside the V8 heap, so the gate doesn't measure them. Engine rule:
   - `SequenceBackdrop` counts every bitmap and texture as w×h×4.
   - The count is capped at 24 MB on T1 and 48 MB on T2 (spec §8.17 VRAM row).
   - Ring size is the largest ±n (n ≥ 1) that fits under the cap.
   - Hold stills are decoded at canvas resolution (≤ 1024 px).
   - Bitmaps are `close()`d when they leave the ring.
   - The gate has three parts: the counter is stable after 10 trips, JS heap stays within +15 MB, and a device memory trace confirms it.
3. **Hook clearance.** The image box is 554 px at 390×780, with the hook at y ≥ 44 and never under the bar; 8 px comes from the dock pad. Publish rejects hooks taller than 12% of the image.
4. **Window on the left.** The shoot guide asks for it and the upload screen shows an overlay; a wrong side gets a **warning, not a block**. **Never mirror garment pixels:** that swaps plackets, the sari pallu shoulder, daura ties, pockets, logos and text. Store `lightSide` per photo (auto-guessed, owner confirms) and ask for a reshoot. Open-shade and bone finishes tolerate a mismatch; A-dark does not.
5. **Wide garments at 390 px.** With r = w/h:
   - r ≤ 0.714: no crop.
   - 0.714 < r ≤ 0.80: height-bound, bleed ≤ 6% per side; the uncropped image shows on `/piece`.
   - r > 0.80: the gate asks for a hung "station pose" (sleeves down; lehenga hung from the waistband ≈ r 0.6–0.75; boxy tee ≈ 0.76). Without one, the piece is left off stations.
   - Any width-bound exception needs an ADR, because it bends master prompt §5.
   - On desktop, height is a maximum and width is capped per station.
6. **Motion frame sizes.** 960w portrait phone frames (1.84 MP ≈ 107 KB each, 7.4 MB decoded) cannot fit any budget. Use 540×1080 phone and 960×600 desktop (≈ 33 KB each). This changes a number in the master prompt (§7.3), so it needs founder approval: ADR 0008 (proposed).

### Engine requirements (one set, serves both)

| Requirement | A | B |
|---|---|---|
| **Garment is a DOM `<img>` on every tier;** the canvas draws only backdrop and shadows (sharpness at DPR 2.6, no colour-pipeline risk, the 546 px test measures a real element). ADR 0007 | ✓ | ✓ |
| One anchor schema `anchor.mode: "hang" \| "stand"`, hook tip auto-detected at publish | ✓ | ✓ |
| Wall-plane shadow from cut-out alpha (+ optional clip mask) | ✓ | ✓ |
| Shadow offsets derived by the engine from {standoff, azimuth, elevation}, one unit system (x vw, y vh) | ✓ | ✓ |
| One Dock component: modes `bottom` / `side`; solid or veil fill as data | ✓ | ✓ |
| Hold = still image, never a clip frame | ✓ | ✓ |
| Plate transforms bound to progress: translate, scale, clipRect | ✓ (plate push) | ✓ (shutter, roof rise) |
| DOM rects anchored to plates | ✓ (S-19 door) | ✓ (signboard) |
| Runtime-light flag per plate (which plates take night tint) | ✓ | ✓ |
| Held `--ground` cut frames | ✓ | ✓ |
| `repeat` stations with poses per index | ✓ | ✓ |
| Decoded-pixel budget (ruling 2) | ✓ | ✓ |
| Missing-frames fallback = plate push | ✓ | ✓ |
| Plate QA script (luma box, palette caps) | ✓ | ✓ |
| Station enter mode: `fade` (280 ms) or `settle` (2%) | fade | settle |
| Code-drawn rod; plinth-top second shadow plane; masked dust and steam | ✓ | n/a |
| Shutter rest position driven by open/closed; photographed fallback hanger prop | n/a | ✓ |
| No-JS order: per-size `<a href="https://wa.me/…">` as the baseline (no server). Optional `/order/whatsapp` accepts only slug + size, builds the price server-side, and redirects only to wa.me | ✓ | ✓ |

### Measure first
- **V1:** the 554 px contract with 5 garment aspects; hook detection on 20 real owner photos; light-side guess accuracy; the evening first screen; `wa.me` hand-off from TikTok, Instagram and Facebook in-app browsers.
- **V4:** AVIF decode time per 540×1080 frame on the reference device (> 16 ms and a flick outruns the ring); real KB per frame vs 33 KB; the decoded-memory counter vs a device trace.
