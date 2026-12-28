# Review: A, The Gallery (V0)

Scores 1–5 per `docs/VISUAL_PHASE.md` §3. Paths are relative to `story/scenarios/`.
Reviewer output was condensed; evidence references kept.

## Owner (O1–O6), owner-advocate

| # | Score | Evidence | What makes it a 5 |
|---|---|---|---|
| O1 her brand | 3 | Tokens live only in the page, not the room (A/CHARTER.md:140); every store gets the same Patan house and the R6 risk admits it (:201); her name only as `{mark}` in the bar (A/STORYBOARD.md:20) | Brand name at the cover; token wash on by default after V2; her real shop-front photo where it exists |
| O2 phone + guide | 4 | A hanger photo on a white wall is already the exhibit (A/CHARTER.md:117); camera height matches the guide (A/BIBLE.md:16); wide pieces are flagged (:156); window-left isn't in the guide (:166) | Shoot-guide amendment; a publish path for flagged wide pieces |
| O3 live ≤ 3 days | 3 | Scenario and finish are data (A/CHARTER.md:135), but `coverLine`, `home.pick`, `storyVariant`, notes, WhatsApp/Viber and hours have no editor; plates re-bake on publish (:143) | Editors or a written seeding runbook with hours |
| O4 price justified | 4 | Context, not claims (A/CHARTER.md:95); "Every price is on the wall" (:102, :114); no fabric/origin line on the phone label (A/STORYBOARD.md:59) | `{fabric}, {origin}` on the phone label at the hero |
| O5 her channels | 3 | WhatsApp on every label; address, Directions and Viber first appear about 11 screens down (A/STORYBOARD.md:95); the B2 trust strip names an area but nothing is tappable (:80) | Tappable Directions and Viber in the trust strip; visit card one tap from the bar |
| O6 share tonight | 3 | Garment, price and WhatsApp on the first screen (A/STORYBOARD.md:78); the Street calls a generated Patan house "her door" | Never claim a door that isn't hers |

Fixes (priority order):
1. **The fake door.** "This is the door." / "ढोका यही हो।" (A/STORYBOARD.md:95) sits over a generated lane (A/PROMPTS.md:113). Use her shop-front photo when she gives one. Otherwise use neutral copy ("Find us"); never "this is" over a generated frame.
2. **Unchecked claims about where things are made.** "Made here" / "यहीँ बनेको" (:90) and "Cut on this table in {area}" (:91) go behind an owner flag (`rooms.atelier.enabled`).
3. **Value line on the phone label:** `{fabric.composition}, {fabric.origin}` inside the 390×780 contract.
4. **Address earlier:** address, Directions and Viber in the B2 trust strip; Viber beside WhatsApp in the bag.
5. **Fewer "not mine" signals and stale copy:** brand name at the cover; "Our pick this week" gets a set-on date and lapses after 7 days; COD coverage comes from her delivery data, not fixed copy.

Also: the chiya glass ("someone just stepped away") sits under "We're closed", which contradicts it. At about 8 s, an empty plinth may read as sold out. V1 must test that.

## Shopper (S1–S6), shopper-advocate

Timing assumptions: Slow 4G ≈ 190 KB/s, 150 ms RTT, 0.65 s connection setup, ≈ 1.0 s hydration, client `no-store` stock fetch ≈ 0.75 s. Estimates, not measurements.

| # | Score | Evidence | What makes it a 5 |
|---|---|---|---|
| S1 | 4 | First frame is the garment at 546 px on a plinth (A/STORYBOARD.md:25,78) | Show more of the shop's range before 1 vh |
| S2 | 5 | First real garment on the first screen (:78) | n/a |
| S3 | 4 | Path 1 holds; Path 2 is tight | Shorten hero → bay 1 |
| S4 | 4 | `INCL. VAT · COD ✓` on screen 1; legal name at the first cut (:78,80) | COD scope and delivery fee next to the price |
| S5 | 3 | Phone holds deliberately alike; room only a 3–6% border (A/BIBLE.md:43–46); the plinth room at 7.55 vh (:89) | Put the memorable frame where phone users actually reach |
| S6 | 3 | 2.0 vh with no garment between hero and bay 1 (:81–85); on /piece "scrolling up past the hold does nothing" (:121) | Cut the empty phone passage |

Re-timed at 390×780: the authors left JS and hydration out of the load maths.
- **Path 1** (bio link → WhatsApp): garment visible ≈ 3.1 s (authors: 2.1 s); WhatsApp at ≈ 6.4 s. **Pass.**
- **Path 2** (second Gallery piece): Add to Bag at ≈ +10.0 s. **Pass by 2 s;** one sold-out size breaks it.
- **Path 3** (index): ≈ 7–8 s, but the text-only list makes her guess.

Fixes (priority order):
1. On phone, cut the passage between hero and bay 1 (B3–B6, :81–84) to ≤ 1 vh. Keep C1 for desktop and /collection. That removes ≈ 1,500 px with no product and the 990 KB C1 dependency.
2. **COD claim untrue for the persona:** `COD ✓` then "in the Valley" (:78,80). COD scope becomes data, plus a delivery fee and ETA line. "Total is confirmed on WhatsApp" (:93) makes her guess.
3. Specify stock as a client `no-store` fetch on hold entry, with priority above the still prefetch queue (:99–102, :137).
4. Add a small cut-out per index row (still `index`, not a grid). Fix the cover price-row overflow: 55 characters > 358 px, and NE is longer (:48–49).
5. **Copy:**
   - "Cloth, then cut." / "पहिले कपडा, अनि कटाइ।" says nothing, and कटाइ reads as harvesting (:174).
   - The closed line must say WhatsApp orders still work (:184).
   - "Runs a thumb large; take your usual" is ambiguous (:177).
   - "Our pick this week" self-hides after 7 days (:186).
   - Don't fade in the LCP garment at first paint (:78).

## Law and feasibility (L1–L6), feasibility-engineer

Frame estimate: ≈ 58 KB per megapixel (30 KB per 0.52 MP).

| # | Score | Evidence | Most important fix |
|---|---|---|---|
| L1 | 5 | Thorough negatives (A/PROMPTS.md:138); two-person check at 100% zoom (:142); no cloth in the Atelier (A/BIBLE.md:60) | Drop "hook with anything on it" from the negatives (it implies hooks are fine) |
| L2 | 4 | 24° sun from the left, shadow offsets derived (A/BIBLE.md:95–97); A-dark is hard sun (16:1, A/CHARTER.md:40) behind soft window-lit phone photos, the likeliest to look pasted | V2 tests A-dark first |
| L3 | 3 | Hook at exactly y 44 with 0 px margin (A/STORYBOARD.md:43). Desktop `maxWidth 0.50` (A/BIBLE.md:122) breaks the lit-field rule. The cover line in cols 1–5 ends at x 0.403, but a 0.50-wide garment centred at 0.62 starts at 0.37, so they overlap | Derive desktop maxWidth from `litField` per station |
| L4 | **2** | The Foyer fits, but the full home walk is 5.2 MB (A/BIBLE.md:228); enhancement bytes break the hard fail | See the budget table |
| L5 | 4 | Slots and variant are data (A/CHARTER.md:135), but `Branch.hours` (A/BIBLE.md:184) doesn't exist (branches/models.py:23–49) | Read hours from `Tenant.settings.fashion_space.hours` |
| L6 | 4 | No-JS printed catalogue is designed (A/STORYBOARD.md:159–166), but "Open now · until 19:30" (:80) is false on a cached ISR page | Weekly hours when no-JS or cached |

| Budget | A's claim | Recomputed |
|---|---|---|
| T0 phone | 282 / 372 | **372 ✓** (incl. hero cut-out) |
| T0 desktop | 347 / 467 | **467 ✗**; defer p6 → 367 ✓ |
| T1 phone, Foyer room | 1,272 (+hero 1,362) | ✓ |
| **T1 phone, full home walk** | ≈ 5.3 MB | **5,676 KB ✗** (3.8× budget, incl. 5 cut-outs) |
| T2 desktop Foyer + enhancement | 1,367 (+900) | **2,267 > 2,200 hard fail ✗** |
| T1 decoded memory | 16.3 MB ring | ring ✓, but plus a 1080×2160 hold still (9.3 MB) = 25.6 MB > 24 MB T1 VRAM cap; also breaks the 1024 px mobile texture cap |

Fixes (priority order):
1. If "home" means the whole walk, turn C3–C5 into plate pushes on T1 (saves ≈ 2,574 KB, leaving ≈ 3.1 MB); C1 and C2 stay the only clips.
2. Hook clearance: image 554 px, hook at y ≥ 44 (cross-scenario rule); bottom pad 24 → 16.
3. Desktop maxWidth from `litField`: K01 0.46, K04 0.38, K06 0.34; move the cover line to cols 1–4.
4. Use the real hours source; no "open now" on cached or no-JS pages.
5. Reject enhancement bytes as written.
6. "Fine film grain" (A/PROMPTS.md:36) inflates AVIF; use AV1 grain synthesis or drop it, and measure at V3.

Hardest to generate: separate portrait and landscape compositions (camera at 1.59 vs 2.53 m); plinth placement within ±1.5%; C5's 8.3 m walk landing on K01 at SSIM 0.98.

## Changes made in revision

Revision 1 by the A visual-director, 2026-12-20. Numbers marked "(ADR 0008)" in the scenario files assume the proposed ADR 0008 is approved.

| # | Fix | Where it landed |
|---|---|---|
| 1 | **The fake door is gone.** No "this is the door" anywhere. The Street copy is "Find us" plus her address. Her shop-front photo (optional, real) is captioned "Our shop, {area}". | STORYBOARD §3.3 and §8; CHARTER §10.7; BIBLE §2 (K09 "no claim") |
| 2 | **"Made here" / "cut on this table" gated** behind `rooms.atelier.enabled`, using only the owner's `rooms.atelier.line`. The walk skips K07 when it is false. | STORYBOARD B10–B11; CHARTER §10.9; BIBLE §1, §2, §9.3 |
| 3 | **COD scope, fee and ETA come from `delivery.zones[]`**, in a delivery row directly under the price. "Pay first" shows for zones without COD. There is no unconditional "COD ✓". The bag total is a read-only server sum, not "confirmed on WhatsApp". | STORYBOARD §1.1, §3.1, §3.2, §8 |
| 4 | **Phone hero → bay 1 is now 1.00 vh** (0.25 trust cut + 0.10 hall settle + 0.65 C2). Phone skips K02/C1. On T1 phone, C3, C4 and C5 are plate pushes or trucks; C2 is the only phone clip. Budgets recomputed with 540×1080 / 960×600 frames: T0 192 / 267 KB; first room 1,332 (phone) / 1,457 (desktop); **phone walk 2,163 ≤ 3,000** (1,968 without the Atelier); decoded 23.1 / 44.9 MB. JS (150 KB gz) and hydration (1.0 s) are in the timed paths. | BIBLE §3, §9; STORYBOARD §2, §5; CHARTER §4, §13 |
| 5 | **Image box 554 px (y 44–598), hook ≥ 44, Dock 182 with a 16 px bottom pad.** Geometry re-derived: d 1.57 m, plinth 600×200×910, arris y 0.767, shadow 0.298 vw / 0.103 vh. Desktop maxWidth comes from litField (K01 0.46, K04 0.38, K06 0.34). Cover line in cols 1–4. Desktop T0 is 267 KB with p5/p6 deferred. | BIBLE §4.1–4.2; STORYBOARD §1; CHARTER §12; PROMPTS §5, §9 |
| 6 | **Hours come from `Tenant.settings.fashion_space.hours`.** Weekly hours on server, cached and no-JS pages; "open now" only client-side after hydration. The closed line says WhatsApp orders still work. **The chiya glass is no longer generated.** It is a photographed prop shown only during open hours (K08, desktop K01 sill). | BIBLE §8; STORYBOARD §3.1, §7, §8; CHARTER §10.3; PROMPTS K01-L, K02, K08 |
| 7 | **The garment is a DOM `<img>` on every tier** (ADR 0007). Station specs use the CROSS_REVIEW schema: `anchor.mode "hang"` with an auto hook, derived shadows, a Dock with bottom/side modes, enter `fade` but none at first paint, runtime-light flags per plate. **The no-JS baseline is per-size `wa.me` links.** `/order/whatsapp` is optional, takes only slug + size, prices server-side and redirects only to wa.me. | BIBLE §4.2–4.3, §5; STORYBOARD §7; CHARTER §14 |
| 8 | **Copy rework.** "Cloth, then cut." becomes the owner `coverLine` (demo "Handloom shirts · Lalitpur"), with the brand name in the bar at the cover. The fit note is now "Cut roomy. Between sizes? Take the smaller." The sold-out line uses size-chart deltas. "Our pick this week" hides after 7 days (`home.pick.setOn`). A value row `{fabric}, {origin}` is on the phone label. Directions, Call, Viber and WhatsApp are tappable in the trust frame. The index has a 96×128 cut-out per row. Nepali lines needing review are marked †. | STORYBOARD §1.1, §2, §3, §8; BIBLE §4.2, §6 |
| 9 | **Stock is a client `no-store` fetch on each hold's entry**, at priority 1 in the load queue (above stills, cut-outs, the 3D chunk and frames). The LCP garment shows at once at first paint, with no fade. | BIBLE §5, §8; STORYBOARD §2 (B0–B1), §5 |
| 10 | **S5: the memorable phone frame is placed deliberately.** It is first paint (the garment on the stone that carries its price) plus the K03 hall settle at 1.15 vh. V1 runs a recall test against a plain-page control, with two next-step fixes. | STORYBOARD §6; BIBLE §1; CHARTER R10 |
| 11 | **Prompts.** "Hook with anything on it" is replaced by "wall hook, peg, nail" (K10 removes "nail"). Grain is removed from prompts and moved to AV1 grain synthesis at encode, which V3 measures (bytes, Android rendering, banding), with a no-grain fallback. | PROMPTS §2, §3, §7, §8 |

Also done:
- V2 tests A-dark first (feasibility L2).
- `lightSide` per photo is a warning only, never mirrored.
- The wide-garment rule is CROSS_REVIEW ruling 5.
- The decoded-pixel budget is ring ±4 (phone) / ±8 (desktop).
- Enhancement bytes: none planned.
- A tap-to-play hero clip poster sits in the trust frame, for V1 to test.

Not fully fixed, with reasons:
- **Editors (O3):** fields such as `coverLine`, `home.pick` with `setOn`, `delivery.zones`, `rooms.atelier`, the shop-front photo and `storyVariant` still have no admin editor (CROSS_REVIEW owner §1, OPEN_QUESTIONS Q5). Onboarding is done by us until they exist.
- **Desktop walk:** ≈ 6.3 MB if every room is walked. ADR 0008 sets no desktop walk cap, and each room is ≤ 1.5 MB.
- **The phone LCP estimate of ≈ 2.2 s sits exactly on target.** It is about 3.0 s if the deferred JS takes equal bandwidth. Only a device measurement can settle this.
- **The bag total needs a read-only server sum route** (engine/backend item); it is not built.
- **The S5 fallback (b) would break the ≤ 1 vh passage rule** and needs a founder decision if V1 calls for it.
