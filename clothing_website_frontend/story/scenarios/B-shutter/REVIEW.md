# Review: B, The Shutter (V0)

Scores 1–5 per `docs/VISUAL_PHASE.md` §3. Paths are relative to `story/scenarios/`.
Reviewer output was condensed; evidence references kept.

## Owner (O1–O6), owner-advocate

| # | Score | Evidence | What makes it a 5 |
|---|---|---|---|
| O1 her brand | 4 | Her name on her signboard in her colours (B/CHARTER.md:141–143); "{street}, since {year}." (B/STORYBOARD.md:19); voice changes per dressing (B/CHARTER.md:130); the facade is still generic | Her real shop-front photo on `/visit`; shutter paint proven at V2 |
| O2 phone + guide | 4 | The station wall is the shoot-guide wall (B/CHARTER.md:24, :48–50); the hook is auto-detected (B/BIBLE.md:65–68); shirt scale is true (:110–114) | V2 composites pass; guide says "window on your left, hook in frame" |
| O3 live ≤ 3 days | 3 | Dressing is data (B/CHARTER.md:133), but there is no hours editor and "If hours are missing, nothing below runs" (B/BIBLE.md:119–121); `since {year}` has no field | Hours required at onboarding; `validateWorld()` errors on B without them |
| O4 price justified | 3 (2 bridal/formal) | Self-admitted weak point: "calm, not luxury" (B/CHARTER.md:92–95, :191; R8 :165); value line desktop-only (B/STORYBOARD.md:46); details only on `/piece` | Fabric/origin on the phone dock; one detail strip in the home walk |
| O5 her channels | 4 | Open/closed on the first screen (B/STORYBOARD.md:19); visit card with landmark, Directions, Call, WhatsApp, Viber (:26); closed still takes orders (B/BIBLE.md:125); Viber only at 5.4 screens | Viber in the dock or bag; status line taps through to Directions |
| O6 share tonight | 4 (street shops) | "My shop, my street, my name on the board" (B/CHARTER.md:76–77); online-only sellers steered to A (R4 :161); at evening bio-link peak the first screen is a tinted closed shutter with no garment (B/BIBLE.md:126) | Fix the night-time first screen |

Fixes (priority order):
1. **Evening bio-link first screen:** cap the exterior night tint so the signboard stays readable; shorten the closed-state rise (0.8 → about 0.4 screen); make "Straight to the clothes →" the main action when closed; run V1 at 21:00 NST.
2. **Real-shop mismatch:** B promises "a real shop I could walk into", so a generated facade that differs from her actual shop is a bigger lie than in A. Show her real shop-front photo on `/visit` and B7. `validateWorld()` warns when a branch has no shutter (mall unit, upper floor) and swaps the copy.
3. **Lift O4:** `{fabric.composition}, {fabric.origin}` on the phone dock; one detail-strip cut between B5 and the index at B6.
4. **Empty pigeonhole shelving** in textile Bay B (B/CHARTER.md:126, B/PROMPTS.md:140–141) reads as "sold out" or "closing down". Replace it with a closed sal cabinet or a plain post.
5. **Hours as a hard requirement,** plus a `since` field. Gate the "Cut and sewn in {city}" line (B/STORYBOARD.md:27) behind the atelier flag.

Also: check the tone of the "Not ours." neighbour-shutter secret (B/BIBLE.md:129) with an owner, since real neighbours will see it. Watch the signboard overlay alignment (R7).

## Shopper (S1–S6), shopper-advocate

Timing assumptions: Slow 4G ≈ 190 KB/s, 150 ms RTT, 0.65 s connection setup, ≈ 1.0 s hydration, client `no-store` stock fetch ≈ 0.75 s. Estimates, not measurements.

| # | Score | Evidence | What makes it a 5 |
|---|---|---|---|
| S1 | **2** | B0 is shutter + signboard + status + cover line; no garment, no price (B/STORYBOARD.md:19). A closed shutter could be any shop | Product evidence on screen 1 |
| S2 | 3 | Garment at 1.0 screen (:22); P3 is "below the fold" and lazy (B/BIBLE.md:190) | Preload P3 + cut-out; shorter shutter scrub |
| S3 | 4 | Path 1 and Path 2 hold | Specify loading order |
| S4 | 4 | Street, "since 2019", open-now on screen 1 (:19); VAT/COD after one scroll (:22); legal name only in the footer (:28) | "Sold by {legal_name}" before the footer |
| S5 | 4 | The shutter rise; "Shutter down at 19:30. The website stays open." (:27) | Tie the garment to the moment |
| S6 | 3 | 0.8 screen of 1:1 shutter scrub with nothing to buy (:20); the escape is a right-aligned text link (:19); no "12 pieces" in the bar | Full-width skip button; index link in the bar |

Re-timed at 390×780:
- **Path 1:** LCP ≈ 2.4 s (authors: ≤ 2.2 s). The first garment lands at ≈ 3.7 s, but only if P3 and the cut-out are preloaded; if lazy, ≈ 0.7 s of blank wall. WhatsApp at ≈ 7.0 s. **Pass.** A slow dragger: garment at ≈ 5.5 s, order intent ≈ 9 s.
- **Path 2** (third piece): Add to Bag at ≈ +7.2 s. **Pass, but only if each station prefetches the next station's plate and cut-out** (unspecified).
- CHARTER:189 says "≈ 4.2 s" while STORYBOARD:94 says 3.3 s; 4.2 is the margin (:107), not the time.

Fixes (priority order):
1. **Screen 1 must sell.** S1 < 3 is a V0 kill criterion until fixed.
   - Put the hero's name and price row in the B0 band as real DOM ("On the door: Khadi overshirt · NPR 4,850 INCL. VAT").
   - Make "Straight to the clothes" a full-width 44 px button.
   - Cut the shutter scrub from 0.8 to ≤ 0.5 screen.
2. **Prime-time first frame is a dark closed shutter.** The shop is closed 19:30–10:00 under a 45% night tint (B/BIBLE.md:125–126), which covers TikTok's evening hours. Lead the band with "Orders any time" and test the evening first impression in V1.
3. **Write the loading order:**
   - preload P3 and the hero cut-out right after LCP;
   - prefetch the next station's assets on each station entry;
   - give the stock fetch priority over images.
4. **Dock name row and numerals:**
   - The 18 px name row can't fit a Devanagari or two-line name at the required line-height; borrow height from the colour row.
   - Numerals are inconsistent: Devanagari digits in `झोला (०)`, `०२/१२`, `७:३०` but Latin in `रु 4,850`, and A uses `NPR`. Use Latin for price, size and stock.
5. **Copy:**
   - Clock-gate the voice lines that state the shop's status (`shutter's up.`, `Open since six.`, CHARTER:130).
   - "खोल्न तल सार्नुहोस्" → "स्क्रोल गर्नुहोस्".
   - "डेलिभरीमा भुक्तानी ✓" is stiff; shoppers say "COD".
   - "पसलमा फोन" is too terse for a button.
   - "M मा २ वटा मात्र" leans toward urgency; prefer "बाँकी".
   - Show the legal name before the footer.

## Law and feasibility (L1–L6), feasibility-engineer

Frame estimate: ≈ 58 KB per megapixel (30 KB per 0.52 MP).

| # | Score | Evidence | Most important fix |
|---|---|---|---|
| L1 | 4 | Good negatives and the one-tell rule (B/PROMPTS.md:56–77); K02 opens "Interior of a small clothing shop" (:113), which invites garments onto empty bars | "a small shop" |
| L2 | 4 | Compass geography is physically right (B/CHARTER.md:33–47); shadow dy hand-set at ≈ 4 cm (B/BIBLE.md:105) vs the derived 8.2 cm; night tint over morning sun strips on the paving | Let the engine derive shadow offsets |
| L3 | 3 | 8 px hook under the bar (B/BIBLE.md:96–101); desktop panel at x 830 (B/STORYBOARD.md:46), so with the garment centred at 518 any w/h > 0.87 at 720 px tall runs under the panel | Move railY; cap desktop width ≤ 624 px |
| L4 | 3 | Phone frames 960×1920 (B/BIBLE.md:36) costed at 30–45 KB (:144–147); unrealistic at 1.84 MP | 540×1080 frames |
| L5 | 4 | Dressing and anchors are data; hours source correct (B/BIBLE.md:119); the "workshop" opening for no-shop sellers (B/CHARTER.md:161) is an undefined asset | Define it or drop it |
| L6 | 5 | T0 *is* the whole story; no-JS shows weekly hours and per-size wa.me links (B/STORYBOARD.md:121–123) | n/a |

| Budget | B's claim | Recomputed |
|---|---|---|
| T0 phone | 395 | **485 ✗** with hero cut-out; P5/P6 lazy → 360 ✓ |
| T0 desktop | 295 | 415 ✓ with hero |
| T1 phone home | 1,115 | at 960×1920 ≈ 107 KB/frame → **2,963 ✗**; at 540×1080 (33 KB) → 1,457 ✓ incl. 3 cut-outs |
| T2 desktop home | 1,135 | at 1600×1000 ≈ 93 KB/frame → **2,527 ✗**; at 960×600 → 1,455 ✓ (keep 1-in-3; 1-in-2 = 1,843 ✗) |
| Decoded memory | not stated | 960×1920 ±3 ring = **51.6 MB ✗**; at 540×1080 = 16.3 MB |

**Ruling on the 8 px hook overlap: not acceptable.** The cut-out includes the hook, so the bar would cover garment-image pixels. "Shoulders start ≥ 30 px below the hook" fails for clip hangers. Data-only fix: move the phone crop up 12 mm so railY = 0.0564 and the hook sits at y 44, use a 554 px image box (44–598), and take the 8 px from the dock pad (18+24+44+44+44+8 = 182).

Fixes (priority order):
1. Motion frames at 540×1080 (phone) and 960×600 (desktop); desktop density 1-in-3.
2. Hook at y ≥ 44, 554 px image (ruling above).
3. Desktop garment width ≤ 624 px; P5/P6 lazy.
4. K02 prompt wording; K08 "same seed" won't register with K09 (B/PROMPTS.md:30), so derive the rise from the P5/P6 split.
5. Engine-derived shadow offsets.

Hardest to generate: the P5/P6 parapet and tulsi alpha split; the K01b inpaint registration; hook-over-bar occlusion at V2.

## Changes made in revision

Rev 1, by the B visual-director. Numbers that depend on the proposed ADR 0008
are marked "(ADR 0008)" in the files.

| # | Fix | Where it landed |
|---|---|---|
| 1 | **S1 kill item.** The B0 band now carries real product evidence as DOM: a 72 px cut-out of the hero (4 KB variant), `ON THE DOOR · {name} · NPR 4,850 · INCL. VAT · COD`, and the whole row is a link to the hero. `Straight to the clothes ↓` is a full-width 44 px `--ink` button. The shutter scrub is cut to 0.40 screen when open and 0.30 when closed; the first garment lands at 0.45 screen (was 1.0). The bar adds `Rail 12`. The hero's name and price paint at FCP (~1.2 s), before LCP | STORYBOARD §1 B0 (diagram + copy table), beats B1–B3; CHARTER §1, §6 |
| 2 | **Evening first screen.** Night tint capped at 25% (pre-dawn 15%, evening 10%). The signboard is untinted DOM. The closed status leads with `ORDERS ANY TIME · SHOP OPENS 10:00`. Closed rise is 0.30 screen + 0.15 hold. The 21:00 screen is designed explicitly. Every status-bearing voice line is clock-gated and generated from hours (B2 captions). A ≤ 1 KB inline clock script sets `data-shop`/`data-sky` before paint, so nothing waits for hydration and a cached page can't claim "open now" | STORYBOARD §1a, B2; BIBLE §4; CHARTER §8 voice rows, R5 |
| 3 | **Real-shop honesty.** The owner's `shopFrontPhoto` appears first on `/visit` and in the B7 card (`THE REAL ONE: {STREET}`). New `locations[code].frontage`: `validateWorld()` warns when it is ≠ `shutter`, and copy swaps ("Closing at", frontage label in status). The "workshop opening" is **dropped**: B errors without a branch and hours, so no-shop sellers use A | CHARTER §9, R4; STORYBOARD B7, B8, §3 `/visit`; BIBLE §4 frontage swap |
| 4 | **Hook ruling.** Phone crop moved up 12 mm (window y 0.077–0.837, top 2.118 m); railY 0.0564 → hook at y 44; image box 554 px (44–598); dock 182 px = 62 info + 24 price + 44 select + 44 act + 8 pad. The info row has 62 px because colours and sizes now share one 44 px row (native radios; overflow → a `Colour ●+2` sheet). Latin names get 2 lines; Devanagari gets 1 line at lh 1.7 + ellipsis, full name in `aria-label` and on `/piece` | BIBLE §2 (K02–K04 crops), §3 (schema, arithmetic); STORYBOARD §1 dock table |
| 5 | **Frames and budgets (ADR 0008).** C1 at 540×1080 / 960×600, 1-in-3 on both. P4 is prefetched on hero entry; P5/P6 are lazy. Desktop garment max width 624 px (right edge ≤ 830). Recomputed: T0 292 / 242 KB; first room 442 / 374 KB; roof room 962 / 930 KB; whole walk 1,604 / 1,504 KB (cap 3.0 MB); plates-only walk 812 KB. Decoded memory: 19.3 MB T1 / 28.9 MB T2. JS: pre-3D 150 KB gz (≈ 0.8 s) + ≈ 1.0 s hydration in every timed path. The 3D chunk is not needed in the first room | BIBLE §6; CHARTER §7, §11; STORYBOARD §4 |
| 6 | **Loading order** written as a 9-step contract: HTML + inline clock → LCP (P1, P2, font, thumb) → preload P3 + hero cut-out + baked shadow → JS/hydrate → hero stock `no-store` high priority → per-station stock, then prefetch the next plate + cut-out + `/piece` RSC → lazy roof → 3D chunk after idle → Save-Data rules | BIBLE §7; STORYBOARD §4 load timeline |
| 7 | **O4.** Value line `{fabric.composition} · {fabric.origin}` on the phone dock (and desktop). New B5b: a detail-strip cut of the hero (hem, stitch, label; optional tap-to-play owner reel) between B5 and the index | STORYBOARD B5b, dock table; CHARTER §6 |
| 8 | Textile Bay B: empty pigeonholes replaced with a **square oiled sal post** (the analogue of the concrete column) | CHARTER §8; BIBLE §2 K04; PROMPTS K04 |
| 9 | Hours are a hard requirement (`validateWorld()` **error** for B without branch + hours). New `since {ad, bs}` field; the cover falls back to `{street}.` without it. "Cut and sewn in {city}" is gated behind `rooms.atelier.enabled`. `SOLD BY {LEGAL_NAME} · PAN` header at B6 and `Sold by` in the B7 card, both before the footer | CHARTER §9; STORYBOARD B6, B7, B8 |
| 10 | Garment as a DOM `<img>` on every tier (ADR 0007). Station schema rewritten to the CROSS_REVIEW form: `anchor.mode: "hang"`, `garment` box, `world` spans, `light`, `shadow` {standoff, softness, opacity} with **engine-derived offsets** (QA reference values only), `dock`, `enter: "settle"`, `runtimeLight`. Settle registration: the `<img>` scales by CSS from the rail anchor on the shared clock. Engine requirement list added | BIBLE §3, §8 |
| 11 | Copy and Nepali: `वा सटर खोल्न स्क्रोल गर्नुहोस्`; `COD` in NE; `पसलमा फोन गर्नुहोस्`; `M मा 3 वटा बाँकी`; Latin digits for price, size, stock, times and counts in both languages. The order button label comes from `contact.orderChannel` (WhatsApp/Viber). Neighbour secret rewritten to `Next door. Say namaste on your way in.`, off by default, owner opt-in. Lines needing native review are marked **[NR]** | STORYBOARD (all copy, [NR] marks); BIBLE §4 secrets |
| 12 | Prompts: K02 "a small shop". K08 is **derived** from the K09 P5/P6 split. Geometry recomputed: the parapet cap moves from 8% to 39% from the bottom, a 31% master-height shift, and P6 is authored 40% taller (cloned plaster) so nothing is exposed. K09 composition constrained for a clean split. C1 first and last frames are fixed; plate push is the fallback | PROMPTS rule 7, K09, K08, C1, acceptance table; BIBLE §2 K08; STORYBOARD B7 |

Also changed:
- K01 is now 28 mm (master 8.9 m), so the phone crop fits board + opening
  above a 310 px band (board y 80–135, opening y 167–452).
- The rev 0 roof parallax numbers (22% / 3%) were wrong and are replaced by
  the derived 39% / 1.9% vh.
- Delivery fee/ETA line on screen 1 (owner data).
- Not fixed here (engine/backend, CROSS_REVIEW): the editors for the new
  fields, the shoot-guide "window on the left" card, and verifying the
  in-app-browser `wa.me` hand-off. Those are V1 tests.
