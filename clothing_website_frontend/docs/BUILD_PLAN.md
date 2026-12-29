# Build Plan: The Shutter

The one plan for building the storefront. Scenario: **B, The Shutter**
([ADR 0009](../decisions/0009-build-scenario-b-shutter.md)). The creative
source of truth is `story/scenarios/B-shutter/` (CHARTER, BIBLE, STORYBOARD,
PROMPTS). Process rules: [WORKFLOW.md](WORKFLOW.md). Tick boxes as work lands.

Legend: 🔒 blocked outside this repo · 🧪 has an automated test · 📱 needs a real-device check.

---

## Strategy: build it in this order, on purpose

```
 M0 Foundation ─► M1 Data bridge ─► M2 A shop that sells (plain, T0) ─► M3 The Shutter on placeholder plates (= V1 animatic)
                                                                                 │
                    M7 Checkout ◄── M6 WebGL increment ◄── M5 Real plates (T0 complete) ◄── M4 Keyframes approved (V2) 🔒
                         │
                         └─► M8 Rooms, secrets, Nepali pass, field test (V6)
```

1. **Selling first, art second.** M2 makes the site sell a shirt in 12 seconds with plain DOM before any story exists. Every later milestone must keep that green.
2. **T0 is the product.** B's signature moments (shutter, roof rise) are plate transforms. The whole story ships without WebGL in M3/M5. Three.js arrives last (M6), as an enhancement that must earn its bytes.
3. **Prove with placeholders before paying for generation.** M3 runs the full storyboard with flat token-colour plates and real garment photos. Generation (M4) starts only after M3's evidence passes.
4. **Data-driven always.** Stations, plates, beats and copy come from manifests and world data, so another story (A) can be added later without engine rewrites.

Toolchain on this machine: Node 22.19.0, npm 10.9.3, git 2.51.

---

## M0: Foundation (gate G0) · ✅ passed 2026-12-20

Goal: an empty but correct app, where every rule that can be automated already is.

- [x] `git init` (branch `main`, nothing committed yet); `.gitignore` (`.env*` except `.env.example`, `.next`, `node_modules`, `reports/raw`, test output)
- [x] Dependency research in `research/deps/` (next, eslint, typescript, vitest, playwright, sharp, server-only), all exact-pinned. **Changed:** `eslint-config-next` dropped because it forces the unsupported eslint 9 (ADR 0011). TypeScript held at 6.0.3; 7 is deferred.
- [x] JS App Router scaffold; `jsconfig.json` (`checkJs`, `strict`, `@/*`). Next 16 conventions confirmed from `node_modules/next/dist/docs`: `proxy.js` (not middleware), async params, Cache Components. **Changed:** the host is a route segment, not a header (ADR 0010).
- [x] `src/styles/`: `tokens.css` (derived `color-mix` tones only, type, motion, space), `base.css` (focus ring, `:lang(ne)`, skip link, clock-gated `[data-when]`), `grid.css`, `print.css`
- [x] `validateWorld()`: four hex tokens + contrast, forbidden keys at any depth, story/dressing/frontage/archetype/paint enums, B needs ≥ 1 location + valid `hours[code]`, secrets ≥ 12 only when enabled, WhatsApp number required. 🧪
  - ⏭ **Carried to M2:** room / section / threshold enums (those world fields don't exist until sections do).
- [x] `src/worlds/stories/b-shutter/`: dressings, frontages, sky tint caps and shutter rise as data
- [x] Fixture worlds `closet-nepal.test` (concrete) and `tana-bana.test` (textile; two branches, one `mall` frontage, no `since`)
- [x] Root layout `app/[site]/layout.jsx`: inline token `<style>` + ≤ 1 KB clock script in `<head>`; `data-world`, `data-story`, `data-dressing`; `DEV_HOST_OVERRIDE`
- [x] `npr.js` (**changed:** hand-rolled lakh grouping, because CLDR 47 `en-NP` groups in thousands and ICU differs per browser), `whatsapp.js`, `hours.js` (UTC+05:45, open/closed, next opening, sky), `clock-script.js` (checked against `hours.js` every 5 min across a week). 🧪
  - ⏭ **Carried to M2:** festival closures in `hours.js` (no `festivals[]` data yet).
- [x] Gates: `forbid.mjs` (gradients, blur, text-shadow, filter, blend, box-shadow, radius > 2 px, gold, colour literals, public secrets), `check-contrast.mjs`, `check-worlds.mjs` (also takes file args), `check-banned-copy.mjs` + `banned-copy.json` (NE list **awaiting native review**), `budget.mjs`. Each gate was proven to fail on a planted violation.
- [x] ESLint `no-restricted-imports` (three/GSAP only in `src/scenes/**`; engine only via `@/scenes/index.js`); `server-only` guards `api-server.js`
- [x] `npm run check` = lint + typecheck + gates + vitest

**Exit G0, measured 2026-12-20:**
- `npm run check` green (76 unit tests).
- `next build` prerenders both stores as static.
- Tokens and the clock script are inline in `<head>`, so there's no flash.
- A bad world fails `check-worlds` (exit 1, three readable errors).
- Home page weight (gzip): HTML 3.7 KB, JS 133.7 KB, CSS 2.2 KB.

**Risk found:** framework JS alone uses 89% of the 150 KB pre-3D budget, leaving about 16 KB for our client code (`research/deps/next.md`).

**Bug found and fixed:** a cross-store render through `/<other-host>` paths (ADR 0010, evidence table).

**Carried to M1:** a known host whose world fails validation currently gets a blank `notFound()` shell; it needs a quiet "closed" page.

**Carried to M2 (status after M2):**
- ✅ e2e regression for the host probes (`tests/e2e/a11y-and-hosts.spec.js`);
- ✅ the closed line "opens at {time}" (clock script sets `--opens`);
- ⏭ M3: a store-branded 404 for unmatched paths (missing pieces already get the store's own 404; unmatched paths still get the neutral global one);
- ⏭ M3: festival closures in `hours.js` and room/section enums in `validateWorld()`;
- ⏭ still open from M1: a known host whose world fails validation shows a blank shell instead of a quiet "closed" page.

## M1: Data bridge (gate G1a) · ✅ frontend done; real-data run waits on 🔒 backend (non-blocking, ADR 0012)

Goal: real catalogue data through one door, safely redacted.

- [x] `src/lib/contracts.js`:
  - DTO typedefs: `PieceDTO` (with `cutout` = `Cutout` carrying `lightSide`, `hookTipY`, `aspect`), `VariantDTO`, `PieceSummary`, `CollectionRef`, `CollectionDTO`, `StockDTO`, `CatalogueHealth`;
  - the `Driver` interface;
  - `stockOf()` (cap 10, low ≤ 3) and `forbiddenKeysIn()`.
  - **Changed:** `WorldDTO` is the validated `World` from `worlds/schema.js`. `delivery.zones[]` and `orderChannel` editing move to M2 with the delivery row.
- [x] `src/lib/api-server.js`:
  - driver switch on `BACKEND_MODE`, with erp lazily imported;
  - `'use cache'` + `${host}:` tags for world, collections and pieces; stock never cached;
  - every DTO passes `forbiddenKeysIn` or is withheld and logged.
- [x] `backend/fixtures/`: catalogues for both stores. Raw stock goes through the same `stockOf()` as erp. No garment photos until M3.
- [x] `backend/erp/` (`http.js`, `meta.js`, `map.js`, `index.js`):
  - re-login 60 s before JWT `exp`, single-flight, one retry on 401;
  - envelope unwrap (lists come raw); pagination walker that refuses foreign-origin `next` links;
  - matrix pinned to the e-commerce warehouse (never transit);
  - whitelist mappers;
  - publish / approval / tax-inclusive filters, each hiding with a reason;
  - slug index;
  - `fashion_space` merge (shops = branches with hours, no guessed owner data);
  - `validatePieceMeta()`;
  - media allow-list (`MEDIA_ORIGIN` only).
  - 🧪 Tests run against a fake ERP **derived from the serializer code (not recorded)**: `tests/fixtures/erp-backend.js`.
- [x] Route handlers:
  - `/api/storefront/stock` (`no-store`, slug-validated);
  - `/api/bag/summary` (server prices + BigInt paisa totals, ≤ 20 lines, qty 1–5, 8 KB body cap);
  - `/api/health/catalog` (dev only, 404 in production).
- [ ] 🔒 **Backend (see [BACKEND_UPGRADE.md](../BACKEND_UPGRADE.md) P0), does not block M2+:**
  - a read-only service role + user (exact codes in BACKEND_INTEGRATION §3.1);
  - seed one tenant's `fashion_space` block (tokens, archetype, hours, `locations[code].frontage`, WhatsApp);
  - seed 3–5 products' `metadata.storefront` (`published`, `approved`, notes);
  - `tax_inclusive = true` on those products.
- [x] 🧪 Parity: fixtures and erp produce identical DTO shapes for piece, collection, collection list and stock.
- [x] `/piece/[slug]` (plain): name, NE name, NPR price `INCL. VAT`, compare-at, colours, sizes with stock, a per-size WhatsApp link without JS. Store-branded `not-found`.
- [x] `scripts/probe-payload.mjs` (HTML, RSC payload, stock API, bag summary) and `scripts/fake-erp-server.mjs`.

**G1a evidence, 2026-12-20:**
- Next was built and served in `BACKEND_MODE=erp` against the fake ERP over HTTP.
- `/piece/boxy-tee` showed:
  - name, NE name and NPR 2,450;
  - sizes S in stock, M gone (on hand 1 − reserved 1), L in stock (raw 25, capped 10), XL "Few left · 2";
  - the inactive XXL variant was not shown.
- The probe found no forbidden keys and none of the denied values (godown name, cost 900.00, on/reserved quantities, off-origin image).
- Planting a value made the probe fail, so it can catch a leak.
- Unpublished and non-VAT pieces were not prerendered and 404 (the first uncached hit is a soft 200; OPEN_QUESTIONS Q14).

**Proven on the real Django backend, 2026-12-27** (`npm run sandbox`, [ADR 0025](../decisions/0025-working-on-the-real-backend.md)): real name, price, sizes and stock on `/piece/[slug]`; the probe with the real warehouse names, cost and stock fields finds nothing in the HTML, RSC payload or stock API. This used seeded test data. A real tenant still needs the 🔒 items above.

**Exit G1a:** with `BACKEND_MODE=erp`, `/piece/[slug]` shows real name, price, sizes, stock from the Django backend; no forbidden field reaches the browser (checked by a test that greps the RSC payload).

## M2: A shop that sells, plain T0 (gate G3-lite) · ✅ passed 2026-12-20 (fixtures)

Goal: the 12-second sale works with **no story at all**. This is the floor every later milestone stands on.

- [x] `src/ui/`: `Price` (NPR, `INCL. VAT`, compare-at, COD note, tabular numerals), `hrefs.js` (tel, Viber, directions). Skip link and visually-hidden live in `base.css`. **Changed:** no separate Frame/Type/Button/Tick primitives; the grid classes and component CSS cover them, and fewer files keep the JS budget.
- [x] `src/features/dock/Dock.jsx`: a 182 px phone dock (info 61+1 · price 24 · select 44 · act 44 · pad 8), and a side column on desktop.
  - **No-JS ordering:** a GET form to `wa.me`. Each orderable size is a radio named `text` whose value is the whole message, so submitting opens WhatsApp with piece, colour, size and price filled in.
  - Colours switch size groups with CSS `:has()`; all groups show where it isn't supported.
  - **Changed:** the colour/size overflow is a horizontal scroll, not a sheet.
- [x] `DockIsland.jsx` (client): Add to Bag, live stock from `/api/storefront/stock` (a cached page can't sell a size that has sold out), "Choose a size", clearing a size chosen under another colour.
- [x] Order channel from world data. Viber opens the chat only: Viber has no prefilled-text link to a number.
- [x] `src/features/bag/`: `store.js` (`fs:bag:v1`, `useSyncExternalStore`, ≤ 20 lines, qty 1–5), `BagCount`, `/bag` with server lines and total, **Send the bag on WhatsApp** (one message, quantities, unit prices, no client sum).
  - **Changed:** no drawer; the bar links to `/bag`.
- [x] Delivery from `delivery.zones[]`: the COD note in the price row only when true ("COD" / "COD in Valley"), a zone table on `/piece` and `/visit`, the main zone on home.
- [x] `LegalBlock` in the footer of every page: legal name, PAN, e-invoice notice, `policy.returnDays` (validated ≥ 7), complaints phone, DoCSCP number if set. "Sold by …" also sits before the index on home.
- [x] `/piece/[slug]`: station (garment box 554 px at 390×780, flat `--ground`) + dock; below: detail strip, notes, fit, `sizeTipOut` when a size is gone, size chart, delivery.
- [x] `/collection/[slug]`: header with the server price range, one station per piece (full screen, sides alternate on desktop), the `index` list, "That's the whole rail."
- [x] `/visit`: a card per shop (address, landmark, weekly hours, Directions, Call, WhatsApp, Viber, shop-front photo slot), then delivery.
- [x] Home (plain): status, cover, door row, "Straight to the clothes ↓", main delivery zone, the door station, the rail index, the visit card.
- [x] Clock script now also sets `--until` / `data-opens` + `--opens`: "Open now · until 19:30" and "Orders any time · shop opens 14:00" are clock-true. Still ≤ 1 KB for a busy week; agreement with `hours.js` is checked every 5 minutes across a week.
- [x] World schema: `delivery.zones[]`, `policy`, `contact.viber`, `locations[].phone`, `heroPiece`. The ERP mapper and fake ERP carry them too.
- [ ] ⏭ **i18n (EN/NE switch): carried to M3.** Nepali names show wherever data has them (piece, collection, zones, brand). An interface language switch needs a routing decision (`/ne/…` vs a cookie) and a native review of every string.
- [x] 🧪 Playwright (`npm run test:e2e`, installed Chrome, no browser download), 35 tests:
  - 390×780 contract on 3 pieces, the home door station and the collection: garment ≥ 546 px and below the bar; price, `INCL. VAT`, COD, a size, Add to Bag and the order button inside the screen;
  - no-JS: the WhatsApp order carries piece/colour/size/price; Add to Bag isn't rendered; the status line never says "open";
  - JS: "Choose a size", live stock overriding the cached page, colour switch, Add to Bag → bag → one message with the server total (NPR 11,700), a tampered bag price ignored;
  - axe WCAG 2.1 A/AA clean on `/`, two pieces, the collection, `/bag`, `/visit` (phone and desktop);
  - skip link, 44 px targets, store-routing regressions (ADR 0010).
- [x] 🧪 Lab timing (`npm run perf:order`): cold load under DevTools Slow 4G + 4× CPU, pick size, order. 5 runs: buy controls visible at 1.50 s, hydrated at 2.86 s, **WhatsApp request at median 2.94 s, worst 2.97 s** (limit 12 s, machine part only).

**Measured 2026-12-20:** shared JS 137.9–140.0 KB gzip per page (budget 150), totals 146–151 KB (T0 budget 450). 142 unit tests.

**Not verified yet:**
- real garment photos (fixtures have none; the box is measured, not an image);
- a real phone (📱);
- a screen reader walk-through (axe is not a screen reader);
- the `wa.me` hand-off inside TikTok, Instagram and Facebook in-app browsers (M3 V1 list).

## M3: The Shutter on placeholder plates (= V1 animatic, gate G1b) · 🟡 built 2026-12-20; G1b waits on 📱/👥 items

Goal: the whole storyboard running for real, before any generation spend. Evidence: [reports/visual/V1.md](../reports/visual/V1.md). Engine decision: [ADR 0013](../decisions/0013-css-scroll-timelines-for-the-walk.md).

- [x] `src/scenes/engine/store.js` (progress, beat, block, station, tier, reduced, shop, sky): a tiny external store, the only way UI talks to scenes.
- [x] `scroll.js` + `progress.js`: native scroll → block on screen and its pinned progress (pure maths unit-tested). `scroll-snap-type: y proximity` only where the walk is.
  - **Changed:** the plates are moved by **CSS scroll timelines** (`view-timeline`, `@property --p`), not by JS. The JS island is ≈ 0.8 KB gz and also runs without the moves (store, aria-live, prefetch, reduced-motion hooks).
- [x] Plates from the manifest with transforms bound to progress: shutter `translateY` + clip to the opening, roof push (P6 39% vh, P5 1.9% vh), shutter fall. `runtimeLight` plates get a flat `--ink` tint layer capped 15/0/10/25% by sky.
  - **Changed:** `PlateStage.jsx` became `Block` + `Plate` (one pinned frame per beat).
- [x] `stations.js` + `<Station>`: x / railY / desktop poses / caps from the manifest → DOM `<img>` + shadow layer. Door 0.50 on phone and desktop (BIBLE rev 1.1); rail-a alternates 0.36 / 0.62 on desktop; rail-b 0.44 / 0.58; `/collection` alternates rail-a / rail-b. Settle is off at T0 by BIBLE rule, so nothing runs until a 3D tier exists.
- [x] Shadow derivation: offsets from standoff / grazing / elevation (`engine/shadow.js`), as a mask of the cut-out's own alpha on a flat ink layer behind the garment. `scripts/bake-shadow.mjs` bakes the soft T0 mask at publish. 🧪 Offsets match BIBLE §3 (16.5 / 8.2 cm → 0.275 vw / 0.068 vh; bays 22.4 / 9.4 cm).
- [x] `<AnchoredRect>`: the DOM signboard on K01 (her name, board face, above the tint, never tinted). Also the B2 caption in the opening.
- [x] Home beats from `stories/b-shutter/beats.js`: band with door row and button, shutter rise 0.40 / 0.30 screen, hard cuts, held `--ground` cuts (B5b up close, B6 index), roof push, visit card on the veil (compact: one-line week, sold by), shutter down, footer rooms from the manifest. Blocks with no content for a store drop out (`resolveBeats`).
- [x] Placeholder plates: flat token-colour shapes with the BIBLE geometry (opening, board, shutter box, rail line, parapet).
  - **Changed:** inline SVG drawn from `plates.js`, not `scripts/placeholder-plates.mjs` images. A store's tokens recolour them, they make no requests, and nothing is generated.
- [x] `scripts/cutout-check.mjs` (+ `scripts/lib/cutout.mjs`): hook tip, hook ≤ 12%, aspect / wide rule, light side, rows to trim. 🧪 on synthetic alpha shapes.
- [ ] 🔒 **Photo set:** 20 real owner phone photos (shirt, kurta, long piece, boxy tee, coat, a few right-lit ones), cut out (manual for now, Q6).
- [x] Reduced motion (no plate moves; 200 ms cross-fades), no-JS (CSS timelines still run; stacked where unsupported), short screens (< 560 px tall) stack.
- [x] Carried from M2: store-branded 404 for any unknown path (`[site]/[...rest]`); festival closures (`closures[code]`, ≤ 10) in `hours.js` and the clock script; rooms as manifest data; a quiet "back soon" page for a known store whose world fails validation.
- [x] Clock script names tomorrow's opening after closing ("Orders any time · shop opens 10:00", the STORYBOARD 21:00 line). Times are encoded as minutes: 789 B (kalo), 995 B busy week + 10 closures.
- [ ] ⏭ **i18n (EN/NE switch): carried to M4.** It needs a routing ADR (`/ne/…` vs a cookie) and native review of every [NR] line; story copy is already in the manifests.
- [ ] **V1 evidence** → [reports/visual/V1.md](../reports/visual/V1.md):
  - [x] 🧪 390×780 contract at every station, with 5 garment aspects;
  - [x] 🧪 lab timing, path 0 on home: median 2.98 s (Slow 4G + 4× CPU);
  - [ ] 📱 timed paths 0–3 + worst case, 5 runs each, reference Android on Slow 4G (protocol for all 📱 items, plus the `/gallery` demo: [reports/device/PHONE_CHECK.md](../reports/device/PHONE_CHECK.md));
  - [ ] 📱 the 21:00 first screen (lab screenshot done);
  - [ ] 📱 the `wa.me` hand-off from TikTok, Instagram and Facebook in-app browsers;
  - [ ] 🔒 hook detection on 20 photos; light-side guess accuracy;
  - [ ] 👥 S1 five-second test with 5 shoppers ("what does this shop sell?");
  - [ ] 👥 shutter-feel check (does a flat plate read as a shutter?);
  - [ ] 👥 roof plate push: if it convinces, record the "plates only" option for M6.

**Measured 2026-12-20:** home JS 139.7 KB gz (budget 150), totals 146–158 KB (T0 450). 174 unit tests; Playwright 58 passed (walk spec 6× repeat, 0 failures).

**Found while building:** a BIBLE K02 conflict (phone x 0.50 vs desktop x 0.36 on one master: the bar couldn't sit under both). **Resolved:** the desktop door anchor is now 0.50 (founder, BIBLE rev 1.1); the desktop dock sizes itself so the garment never runs under it. Details in V1.md.

**Gallery as a home story (ADR 0020, 2026-12-21):** `world.story` picks the home per store (`b-shutter` | `a-gallery`). Closet Nepal's fixture home is the Gallery with a T0 tier (baked stills, `npm run gallery:bake`); Tana Bana stays on the Shutter. B's specs run on a Shutter-pinned build (`npm run build:e2e`). Measured: home JS 143.2 KB gz for both stores (Shutter home was 139.9), CSS 8.7 KB; 268 unit tests; Playwright 97 passed, 0 failed (6 workers).
- [x] Phone prints of photos wider than 2:3 fell under 546 px (4:5 suit: 458 px on 390×780). **Fixed 2026-12-22:** the Gallery applies DESIGN_SYSTEM §4's wide rule (`phonePrint`: crop ≤ 6% a side, full width if needed; > 0.80 doesn't hang) in T0, live and the baked phone stills. Suit now 384×546. 279 unit tests; Playwright 97 passed.

**Exit G1b:** V1 report shows S1 ≥ 4 (5-second test), every path ≤ 12 s on the device, the 390×780 contract green, and an evening first screen that reads as open for orders. If S1 fails: redesign B0 on paper (director agent) before M4.

## M4: Keyframes (V2) 🔒 founder approval (tool chosen: Gemini platform, ADR 0015)

> 🟡 **Prep done 2026-12-20, generation blocked** ([ADR 0014](../decisions/0014-m4-prep-before-g1b-evidence.md)). Nothing has been generated or paid for. Generation needs G1b passed (device + shoppers) and a Bible row in `story/APPROVALS.md` (founder: "not yet"). Q2 is decided: Gemini platform ([ADR 0015](../decisions/0015-gemini-platform-for-generation.md)).

- [ ] Founder reads `story/scenarios/B-shutter/` → row in `story/APPROVALS.md` (Bible approved)
- [x] Tool and licence decision (Q2) → `research/generation/`: **Gemini platform**, ADR 0015 (2026-12-20)
  - [x] Research note: [research/generation/q2-tools-and-licences.md](../research/generation/q2-tools-and-licences.md) Gemini platform (`gemini-3-pro-image` stills, `veo-3.1-generate-001` first + last frame); no fallback tool adopted; Midjourney, Runway and the FLUX API rejected; Adobe deferred
  - [x] Founder accepted the note (2026-12-20)
  - [ ] Before the first paid call: F1 billing owner, F2 lawyer read of the indemnity, F3 budget cap, F4 AI disclosure, F5 re-verify terms on the day
- [x] Shared placement maths: `src/scenes/engine/placement.js` (`stationBox`, `barRect`), the same numbers as `Station.module.css` (unit-tested: door 1440 → 467–973; rail-a 0.36 → 624 px ending at 830; clear of the dock at 1440/1280/1024; phone 44–598)
- [x] `scripts/composite-preview.mjs` (sharp; `npm run composite:preview -- [--world] [--cutout] [--plates]`): plate + bar + dock + real cut-out + derived shadow at every station pose, 390×780 and 1440×900 → panels + contact sheet in `reports/composite/`. Tested on placeholder plates and synthetic shapes only; without a cut-out it draws the box outline, never a garment
- [x] `scripts/register-inpaint.mjs`: K01b = K01a outside the opening, the tool's edit inside it, proven pixel-identical outside (no candidate tool gives an exact mask)
- [ ] Generate concrete dressing first: K01a, K01b (inpaint), K02, K03; two to three seeds each per PROMPTS
- [ ] Composite preview run on the real stills with a real phone photo cut-out → contact sheet for review
- [ ] Founder approves stills + composites ("placed, not pasted"); fix the room, never the garment
- [ ] Then K04–K11 and the textile dressing

**Exit:** approved masters for one dressing, with composites signed off.

## M5: Real plates, T0 complete (V3)

> 🟡 **Prep done 2026-12-20; no real plate shipped** ([ADR 0016](../decisions/0016-m5-prep-before-approved-masters.md)). The tooling is tested on synthetic masters only. Waiting on M4's approved masters (themselves waiting on G1b). **Template Test is green: 8 of 9** since the rev 1.2 archetype profiles landed (2026-12-20, see below).

- [x] `scripts/make-plates.mjs` (`npm run plates:make -- --dressing=concrete`): master → export window (BIBLE §2 crop; P6 runs to its 1.4× extent) → Lanczos resize → AVIF + WebP at 540×1080 / 1600×1000 → `public/assets/story/b-shutter/<dressing>/manifest.json` with real byte counts and the master's hash. P2 is cut from K01a, transparent outside the opening. Refuses to write into `public/assets/story/` without a keyframes/plates row for the dressing in `story/APPROVALS.md`. The K09 near/far split stays a manual step (PROMPTS §1.7)
- [x] `scripts/plate-qa.mjs` (`npm run plates:qa`): BIBLE §5 caps on the AVIF that ships: saturation per 7×7 cell (12%; sky 25%), station-wall L* 62–78 and b* +2…+6, pure white/black ≤ 1% (the shutter-box shadow exempt). Thresholds are data in `scripts/lib/plate-qa.mjs`
- [x] Swap is config only: `src/lib/story-plates.js` reads the manifest; `Plate` renders AVIF/WebP `<picture>`s sized to the export window, the real shutter clipped and moved like the placeholder. No manifest or a bad one → placeholders (law 1). Plates live under `/assets/` because `src/proxy.js` serves only `/assets/*` as static files (unit-tested)
- [x] Loading order (BIBLE §7), unit + e2e tested:
  - P1 + P2 high; once real plates exist, the hero's plate and cut-out are eager + low (before that the cut-out stays the LCP);
  - the hero's stock on hydration (`priority: "high"`), a rail station's only when its block comes into view;
  - the engine warms the next block's images, and the roof's from three blocks out (≈ 70% of the rail section);
  - Save-Data or 2G: the next block only.
  - Not testable until real files exist: actual request order and timings.
- [ ] 🧪 Budgets from real files (T0 ≤ 450 KB incl. hero; first room; walk ≤ 3.0 MB); 📱 LCP ≤ 2.2 s target on the reference phone; CLS ≤ 0.02. `make-plates` prints plate KB against the BIBLE §6 estimates
- [x] Template Test: two fixture stores (concrete vs textile, opposite palettes) differ in ≥ 5 structural ways. **Green, 8 of 9** ([reports/visual/template-test.md](../reports/visual/template-test.md); `test.fail` removed). Was 1 of 9 (one walk for every archetype). Fix: BIBLE §10 archetype profiles (rev 1.2, approved 2026-12-20, [ARCHETYPES.md](../story/scenarios/B-shutter/ARCHETYPES.md) §7), all data:
  - `profiles.js` (`resolveProfile(world)` by `world.archetype`): per-profile walk, rail stations, threshold, footer, nav. Streetwear is today's walk, unchanged (walk/loading e2e untouched);
  - traditional: B6 index first, rail-b then rail-a, B4a atelier cut (`offset-5-7`, K06 placeholder `P7`, dropped when `rooms.atelier.enabled` is off), `/atelier` room (404 when off), footer colophon → branches → rooms → legal, nav `The collection · Visit us · Your bag` (NE [NR]);
  - `fold` threshold: P2 drawn as two half-clips moved outward by the same `--rise`; rests 15% open / 0% closed or unknown; reduced motion cross-fades (e2e);
  - light per dressing (`stations.js` `LIGHT`, `litStation`): concrete hard 0.4 / 20°·15°, textile soft 0.8 / 25°; shadow bake and composite preview read it;
  - `data-recipe` on every block, `data-threshold` on the street, `data-light` on every station: the Template Test reads them directly;
  - world schema: optional `colophon` (one line, ≤ 80 chars; ERP `fashion_space.colophon`, BACKEND_UPGRADE).
  - Not yet: the formal profile's 900 ms door light hold is data only (no light to hold on placeholder plates); traditional path 2 (first garment → rail) not re-measured on the reference phone; textile placeholder P2 still draws shutter ribs (the dailo leaves come with the textile K01a master).
  - The 9th dimension (nav placement) stays the same by design: same places, different phrasing.

**Exit:** the full Shutter story, shoppable, on every device, with zero Three.js bytes.

## M6: WebGL increment (V4/V5): only if it earns its bytes

- [ ] Dependency research and pins: `three`, `@react-three/fiber` (major must match React), maybe `detect-gpu`
- [ ] `tier.js`: decide once per session; downgrade watcher (fps < 24 for 2 s); session cache
- [ ] Lazy 3D chunk loaded after idle and after the dock is interactive; ≤ 400 KB gz 🧪
- [ ] `WorldCanvas` persistent in `(world)/layout.jsx`; backdrop + live shadows only (garment stays DOM)
- [ ] `SequenceBackdrop` for clip C1 (roof rise): density ladder (key frames → 1-in-3), 540×1080 / 960×600 frames, decoded-pixel budget (24 / 48 MB), ring `close()`, missing frames → plate push
- [ ] 📱 V4: real KB per frame, AVIF decode time per frame (> 16 ms → rethink), memory counter vs device trace, heap after 10 trips
- [ ] **Decision (ADR):** keep C1 or stay plates-only, based on the measured visible gain

**Exit:** T1/T2 add live light and the roof clip with no regression in any M2/M5 gate.

## M7: Checkout (gate G4) 🔒 backend `apps/storefront` (BACKEND_INTEGRATION §9, items 1–5)

- [ ] `backend/storefront/` driver + BFF allow-list (`POST /api/revalidate` is built, ADR 0025)
- [ ] Counter: phone + OTP → name → district/municipality/ward/tole + landmark → payment (COD per API risk, wallets) → review (server quote; VAT never double-charged)
- [ ] Idempotent place; confirmation; `/track/[orderNumber]`
- [ ] Failed payment returns to the same step with the bag intact; checkout has no story, no motion beyond fades

## M8: Rooms, secrets, Nepali pass, field test (V6)

- [ ] `/atelier` (only with `rooms.atelier.enabled`), `/bag` K07 band, `/back-room` (noindex), Plan, menu room index
- [ ] Secrets (off by default; ≥ 12 when on; never gate anything); "Not ours" neighbour only on owner opt-in
- [ ] Search overlay (per-store index ≤ 40 KB gz, EN/NE/transliteration)
- [ ] Owner reel tap-to-play (HLS) in the detail strip
- [ ] Native Nepali review of every [NR] line; legal text re-verified live
- [ ] **Field test (V6):** 5 shoppers + 2 owners (one formal or bridal) in Nepal on their own phones; scorecards → keep B, or build A from its paper

---

## Parallel tracks (not blocked by the milestones above)

| Track | Owner | Needed by |
|---|---|---|
| Backend `apps/storefront` (hand-off list) | backend | M7 |
| Admin editors for `fashion_space` + `metadata.storefront` fields | admin frontend | M8 / first real store |
| Shoot guide update ("window on your left", "hook in frame", never mirror) + bilingual card | us + founder | M3 photo set |
| Cut-out pipeline decision (Q6) | us | M3 |
| Media hosting / CDN (Q7) | backend / ops | M5 |
| Fonts with licences (Latin + Devanagari pair per dressing) | us | M2 |

## What "done" means for the whole build

Everything in [WORKFLOW.md → Definition of done](WORKFLOW.md#definition-of-done), plus: one real store onboarded **by data and photos only**, with the time it took recorded.
