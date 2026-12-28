# A-gallery "The Gallery": Scene Charter (V0, revision 1)

- Scenario: A, "The Gallery" (`docs/VISUAL_PHASE.md` §1, column A)
- Status: V0 revision 1, made after the three reviews in [REVIEW.md](REVIEW.md) and the shared rulings in [../CROSS_REVIEW.md](../CROSS_REVIEW.md). Nothing is generated until V0 passes and `story/APPROVALS.md` has a row.
- Binding decisions:
  - ADR 0007 (garment is a DOM `<img>` on every tier, accepted).
  - ADR 0008 (budgets and frame sizes, **proposed**). Every number that depends on ADR 0008 is marked "(ADR 0008)".
- Companions: [BIBLE.md](BIBLE.md), [STORYBOARD.md](STORYBOARD.md), [PROMPTS.md](PROMPTS.md).
- Date: 2026-12-20

---

## 1. One-sentence idea

**An old Patan brick house, lime-plastered inside, where each piece hangs alone at a pale lime plinth in morning light from a window on the left, and its price, fabric and delivery terms are written on the plinth.**

The architecture is local, the treatment is a gallery's, and nothing is
hidden. The building is generated atmosphere, used the same way for every store on A. We never
claim it is the owner's real shop. Her real shop appears only through her
own photo and her own address (§10.7).

## 2. Three materials

One building, two finishes. Geometry, cameras and stations are identical; only surface values change.

| # | Material | Where | A-dark (formalwear) | A-bone (womenswear) |
|---|---|---|---|---|
| 1 | Hand-troweled lime plaster (chuna), matte, trowel arcs 200–400 mm | Walls, floor screed, every plinth | Charcoal-umber: L\* ≈ 30 in the key, ≈ 10 in shade | Natural lime: L\* ≈ 88 in the key, ≈ 72 in shade |
| 2 | Old-growth sal timber | Lintels, plank doors, the Atelier table, the Counter, one bench | Oiled, near-black | Limed, grey-blond |
| 3 | Patan brick, lime-pointed | Street facade, the desktop Foyer window reveal | Soot-darkened | Under faded limewash |

- Every station plinth is the same pale lime block: **600 wide × 200 deep × 910 mm tall**, standing against the back wall. The derivation is in Bible §4.1.
- Minor, not a fourth material: thin blackened-steel glazing bars, only ever seen edge-on.

## 3. Light

- **One key, from screen-left, in every frame:** low morning sun, 24° elevation, striking the back wall at 50° to its plane. Shadows fall right and slightly down.
- **Colour:** key 5,200 K, fill 6,500 K. This is near the daylight-by-a-window of the owner's phone photos, not golden-hour orange.
- **Quality:**
  - A-dark: direct sun, crisp edges, 16:1 contrast.
  - A-bone: sun through an unbleached cotton blind, soft edges, 4:1.
  - **A-dark is the harder pairing** (hard sun behind soft window-lit photos), so V2 tests it first.
- **Lit-field rule:** at every station the garment box plus a 3% margin lies inside one patch of light. A light edge never crosses where a garment will hang, because we never shade a real photo (law 4).
- **Each room has its own light shape:**
  - Foyer: a tall parallelogram from a window.
  - Gallery bay: a 0.9 m band from a slit window.
  - Plinth room: a trapezoid pool from a clerestory, with darkness around it.
- **No beams in the air, haze or dust in generated frames.** Dust motes are an opt-in, code-drawn, masked secret.

## 4. Camera

- **One lens and one height:** 40 mm full-frame equivalent at f/8, 1.30 m, level, verticals parallel. This matches the shoot guide ("phone at chest height of the garment, level").
- **Grammar: arrive by walking, leave by cutting.**
  - A station is reached by a dolly, or on T1 phone often by a plate push (Bible §3).
  - It is left by a hard cut. Between rooms the cut passes through a held `--ground` frame.
  - The garment (a DOM `<img>`, ADR 0007) exists only during holds.
- **Phone pace:**
  - Hero hold: 0.90 vh.
  - **Hero → bay 1: exactly 1.00 vh with no garment.** That is a 0.25 vh trust cut, a 0.10 vh settle on the hall, and a 0.65 vh dolly.
  - Each further piece: 1.40 vh.
- **Desktop pace:** keeps the Foyer → hall walk (K02, C1), 2.0 vh from hero to bay 1, because a desktop screen shows the architecture.

## 5. Hero object

- The hero is the owner's real hanger photo, a DOM `<img>`. It hangs from a 2 px rod drawn by code, in front of the pale plinth, its hem level with the plinth top.
- On a phone, the plinth's front face **is** the buy panel. The label starts exactly at the plinth's front edge (y 598) and carries:
  - the piece's fabric and origin;
  - the price with VAT;
  - the owner's delivery terms;
  - sizes;
  - Add to Bag;
  - her order channel.
- The eye lands on the garment because it is the only object in the brightest light, the only thing with colour in the frame, and 71% of the screen's height.

## 6. Stillness (what never moves)

- The plinths, walls, openings and light shapes.
- The light direction. It drifts at most ±3° in T2, as a 6 px plate parallax.
- The rod, the label, and the garment during a hold.
- DOM text while the camera moves.

## 7. What moves, and why

| What moves | Why |
|---|---|
| Camera dolly or plate push between stations | The walk. Each piece is earned with a short walk, which sets value by pacing. |
| Hard cut on leaving a station | The garment never moves and never needs tracking. The single Gallery clip is reused for every piece. |
| Garment opacity 0 → 1 over 280 ms at hold start | "Arrive, then appear." **Not at first paint:** the LCP garment is shown at once, with no fade. |
| Backdrop exposure (runtime) | Night, pre-dawn, festival. Backdrop layers only. The garment element can't be reached (ADR 0007). |
| T2 pointer/tilt parallax ≤ 2.2° / 3.0° | Depth while held. Off under reduced motion. |

## 8. Promises

- **Shopper promise:** every piece gets a room to itself. Under it, in writing: its fabric, its real price with VAT, how and when it reaches you. Two taps to order.
- **Owner promise:** the hanger photos you took by your own window hang in a building that looks like a studio composed it. Your name is at the door, and your colours, words, delivery terms, WhatsApp or Viber, and real address are on every label.

## 9. Why it sells (honestly)

**Desire.**
- One piece per room, in clean side light, signals "chosen, not stocked".
- The shopper meets NPR 4,850 next to `Handloom cotton, Bhaktapur` and a garment with a room to itself, not next to 40 thumbnails. The value comes from context and a fact, not claims.
- Detail stills and the owner's own short clip follow on `/piece`.

**Trust.**
- Price with VAT plus her real delivery terms (COD scope, fee, days) are on the first screen.
- Seller legal name, address, Directions, Call and Viber appear at the first cut (0.90 vh).
- A gallery that writes every price on the wall is the opposite of "inbox for price".

**Honest limits.**
- It does not fix a bad photo. Hence the shoot-guide amendment (window on the **left**, hook in frame, never mirror) and the publish gate (Bible §6).
- One piece per viewport is slow for a big catalogue. "All 12" in the bar opens the `index` (mono number, a small cut-out, name, price) from the first screen.
- Phone holds look alike by design (§11, R10). The one memorable phone frame is placed deliberately and tested in V1 (STORYBOARD §6).

## 10. Designing against "cold, elitist, not mine"

1. **The building is from here:** Patan brick, sal, lime, 600 mm reveals.
2. **Every price is on the wall.** Used once, at the hall: "Every price is on the wall." / "हरेक मूल्य भित्तामै छ।"
3. **Someone is in, only when true.** A clear glass of milk tea (chiya) is a photographed **prop**, not generated.
   - It shows at the Counter hold, and on the desktop Foyer window sill, **only during opening hours** (with JS, from `Tenant.settings.fashion_space.hours`).
   - Closed, or with no JS: no glass. This removes the old contradiction with the closed line.
4. **Speed is respect.** The first screen has the garment, price, delivery terms, sizes, Add to Bag and her order channel. "All 12" is always in the bar.
5. **Her format is the exhibition format.** A hanger photo on a white wall is exactly how pieces hang here. She needs no model and no mannequin.
6. **Her name at the door.** On the home cover the bar shows her **brand name as text** and her `coverLine` (≤ 28 characters, a line that tells a shopper what she sells).
7. **Her real shop, never a fake one.**
   - The generated lane (K09) carries **no claim**. Its copy is "Find us" with her address.
   - If she uploads a shop-front photo, it appears in the visit card as a real image, captioned "Our shop, {area}".
   - We never write "this is the door" over a generated frame.
8. **Video near the first screen.** At the first cut (0.90 vh), a tap-to-play poster of her 10 s clip of the hero, if she has one (9:16, 8 KB poster, video fetched only on tap). V1 tests whether it helps.
9. **Claims are data.** "Made here", "cut on this table" and the Atelier room exist only when `rooms.atelier.enabled` is true, in her words (`rooms.atelier.line` / `_ne`). Otherwise the walk skips the Atelier.

## 11. How it flexes

### 11.1 Across archetypes

| | A-dark (formalwear default) | A-bone (womenswear default) |
|---|---|---|
| Surfaces and light | §2 dark column, crisp, 4 stops | §2 bone column, soft, 2 stops |
| Threshold | Dissolve-through-light: held `--ground` 180 ms | Settle: held `--ground`, C4 as pan-and-settle |
| Type | Editorial serif, sentence case | Soft-contrast serif, light humanist sans |
| Wall shadow | opacity 0.50, blur 0.008 vh | opacity 0.30, blur 0.023 vh |

Selection is data: `story: "A-gallery"`, `storyVariant: "dark" | "bone"`. Both are new fields that need an editor (CROSS_REVIEW, owner §1). Until editors exist, we onboard the store ourselves.

### 11.2 Across any four-token palette

- Interior chroma is ≤ 6 (LCh). Brick appears only on the Street and in the desktop Foyer reveal.
- Tokens live in DOM: the bar, the plinth-face label, the wall label, the trust frame and the footer. `--earth` is used for the 2 px label rule and the open-now dot.
- **Token wash:** `out = mix(frame, mix(--ink, --ground, luma), 0.15)`, applied to backdrop layers only.
  - It is **on by default if V2 approves it** (owner O1).
  - In T0 it is baked into the plates at publish.
- V1 runs three token sets:
  - formal `#e9e5dd / #0c0c0c / #85807a / #5c4c3b` on dark;
  - womenswear `#efe9e1 / #2a2826 / #8a7f72 / #8e5f49` on bone;
  - adversarial dark ground `#141414 / #f1eee8 / …`.

## 12. T0 plate list (before `load`, no interaction; the CROSS_REVIEW ruling 1 definition)

| Plate | Content | z | Depth | Phone KB | Desktop KB |
|---|---|---|---|---|---|
| p1 `K01-room` | Back wall, light field, plinth body (opaque) | -600 | 0.30 | 70 | 90 |
| p2 `K01-plinth` | Plinth top face and arris (alpha) | -40 | 0.90 | 20 | 20 |
| p3 `K01-reveal` | Window-reveal edge, x 0–0.03 (alpha). **Desktop only.** Nothing ever passes in front of a phone garment. | +180 | 1.35 | n/a | 25 |
| p4 `shadow:<hero>` | Wall shadow baked from the cut-out alpha at publish (alpha) | -60 | 0.95 | 12 | 12 |
| hero cut-out | DOM `<img>`, the LCP element, never faded at first paint | 0 | 1.00 | 90 | 120 |
| **Total** | | | | **192 ≤ 450 ✓** | **267 ≤ 450 ✓** |

Deferred until after `load` + idle (not T0): the K02 and K03 stills (desktop) and the K04 still (both). This is p5/p6 in the previous draft.

## 13. Budget summary (arithmetic in Bible §9)

| Item | Phone T1 | Desktop T2 | Cap |
|---|---|---|---|
| T0 (before `load`) | 192 KB | 267 KB | 450 KB |
| First room (everything before scrolling past the hero) | 1,332 KB (ADR 0008) | 1,457 KB (ADR 0008) | 1,500 KB (ADR 0008) |
| Largest later room | 275 KB (ADR 0008) | 1,310 KB (ADR 0008) | 1,500 KB (ADR 0008) |
| Whole home walk | **2,163 KB** (1,968 without Atelier) (ADR 0008) | 6,258 KB (no desktop walk cap) | 3,000 KB, T1 phone (ADR 0008) |
| Pre-3D JS | ≤ 150 KB gz | ≤ 150 KB gz | 150 KB gz |
| Decoded pixels | 23.1 MB | 44.9 MB | 24 / 48 MB |

- Clips actually used: phone T1 uses **C2 only** (C3, C4 and C5 are plate pushes). Desktop T2 uses C1–C5.
- Generated:
  - **Stills:** 38 per Bible §10 (phone K02 is not generated).
  - **Clips:** 18. Portrait C1 is not generated, because no phone route uses it. Portrait C3–C5 serve only T2 portrait devices.

## 14. Failure behaviour

| Condition | What she sees |
|---|---|
| No JS | The "printed catalogue": one `100svh` section per station with the still, the garment `<img>`, the baked shadow `<img>`, and a label. Size pills are **per-size `wa.me` links** (and Viber if configured). Hours are shown as **weekly hours**, never "open now". No Add to Bag. |
| Before hydration (JS on, ≈ 1.8 s after first paint) | Size pills are native radios. The order button is a plain `wa.me` link without size, so a tap still gives order intent. |
| WebGL blocked or context lost | T0 plates. The same stations and labels. |
| Reduced motion | Scroll-snap between holds, 200 ms cross-fades, no parallax, no 280 ms garment fade |
| Save-Data or 2G | T0. No clip frames. Prefetch only the next hold's still and cut-out. |
| Frames late | The hold shows its still (always loaded first). The dolly falls back to a plate push, then a cut. |
| Backend down / stock fetch fails | The last ISR page. The stock line reads "Ask us on WhatsApp for stock" / "स्टकबारे WhatsApp मा सोध्नुहोस्" with the "as of" time. Never a fake "in stock". |

## 15. Risks and mitigations

| # | Risk | Mitigation | Proven at |
|---|---|---|---|
| R1 | Cold or elitist to TikTok shoppers | §10 measures. Garment plus terms on screen 1. Hero → bay 1 in 1.00 vh. "All 12" with pictures. | V1 (5 shoppers), V6 |
| R2 | "Not mine" to a New Road owner | Her name and cover line at the door. Her shop photo and address. Her words. No fake door. | V1 (2 owners) |
| R3 | The real photo looks pasted, worst in A-dark | 5,200 K key, lit field, level 1.30 m camera, shoot guide "window on your left", `lightSide` per photo (warn, never mirror) | V2, A-dark first |
| R4 | An empty plinth on arrival reads as "sold out" | The plinth enters only in the last third of C2. The appear is synchronised with the snap. | V1 (at about 8 s) |
| R5 | Choppy scrub on Slow 4G | Holds are stills. On T1 phone C2 is the only clip. Plate-push fallback. | V4 |
| R6 | Same building for many stores | Name, cover line, tokens with wash, shop photo, type | V6, founder |
| R7 | Wide garments | CROSS_REVIEW ruling 5: r ≤ 0.714 no crop; bleed ≤ 6% up to 0.80; above that a hung "station pose" or the piece is left off stations | V1 (5 aspects) |
| R8 | Generated light edges cross the garment box | Fixed lit field in the prompt. QA luma check (≤ 8%). | V2 |
| R9 | Night tint on a sunlit frame | −1.0 EV plus ink wash. The closed line says orders still work. | V2 |
| R10 | Phone holds look alike (S5 = 3) | The memorable frame is placed at first paint plus the hall settle at 1.15 vh, and tested with a recall task (STORYBOARD §6) | V1 |
| R11 | `wa.me` hand-off fails inside TikTok, Instagram or Facebook in-app browsers | The order channel is data (WhatsApp or Viber). V1 tests the hand-off. | V1 |
