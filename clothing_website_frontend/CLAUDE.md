# CLAUDE.md: working rules for this repo

Public storefront for Nepali clothing brands ("Fashion Space"). Next.js App
Router, **JavaScript + JSDoc**. Backend: `../clothing/backend` (Django).
The founder owns all three parts: this site, the backend, and the admin app
(`../clothing/clothing_admin_frontend`, TypeScript + Tailwind) ([ADR 0033](decisions/0033-orders-on-the-site-and-one-backend.md)).

## Before any task

1. Read [README.md](README.md), then the doc for your area:
   architecture → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md);
   data/backend → [docs/BACKEND_INTEGRATION.md](docs/BACKEND_INTEGRATION.md);
   UI → [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md); the Rack's look and motion → [docs/VISUAL_DIRECTION.md](docs/VISUAL_DIRECTION.md);
   search and shared links → [docs/SEO.md](docs/SEO.md);
   3D/scroll → [docs/SCROLL_STORY.md](docs/SCROLL_STORY.md) and [decisions/0003](decisions/0003-hybrid-scroll-story-engine.md);
   process → [docs/WORKFLOW.md](docs/WORKFLOW.md).
2. Check [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md) for the current milestone. Do not start a later milestone while a frontend-owned gate item is red. Items marked 🔒 (backend) do not block ([ADR 0012](decisions/0012-frontend-phases-not-blocked-by-backend.md)). M4 prep (no generation, no spend) may run before G1b's device/shopper evidence ([ADR 0014](decisions/0014-m4-prep-before-g1b-evidence.md)). M5 prep (tooling on synthetic masters, no real plate shipped) may run before M4's approved masters ([ADR 0016](decisions/0016-m5-prep-before-approved-masters.md)).
   Backend changes are made in `../clothing/backend` itself, with tests; the website's part is `apps/storefront`. `../clothing` is a separate git clone, so commit there separately. What is still missing: [BACKEND_UPGRADE.md](BACKEND_UPGRADE.md); garment photos: [CHANGES_FOR_BACKEND.md](CHANGES_FOR_BACKEND.md).
3. Authority when sources disagree: spec §1.3 law → [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md) → backend spec → rest of spec → blueprint (market facts only) → taste.
   Live backend code beats any spec's description of it.

## The law (a violation is a bug)

1. Home is 3D on every device: T2 realtime, T1 reduced, T0 baked plates. Never broken or empty. (The Rack, story `c-rack`, is 3D in CSS perspective on every device, and real WebGL cloth where there is a GPU; [ADR 0024](decisions/0024-real-clothes-on-the-rack.md).)
2. Exactly four colour tokens: `--ground --ink --stone --earth`. Everything else via `color-mix()`; the one inverted surface is `data-tone="ink"` (`src/styles/tokens.css`). Sections never get a colour each; colour comes from the clothes ([ADR 0024](decisions/0024-real-clothes-on-the-rack.md)).
3. No decorative gradients, glow, neon, glass blur (`backdrop-filter`), champagne gold, text-shadow. (Exception: the Studio design, `src/sections/studio/`, may use soft gradients, glass, soft shadows and rounded corners; [ADR 0021](decisions/0021-studio-redesign.md). The Rack, `src/sections/rack/Rail.module.css` and `Disc.module.css`, may use gradients for light only: daylight on its wall, the round of its steel bar and hoop; and `ShoeFloor.module.css` and `Orbit.module.css`, the soft shadow behind a shoe and the round of the ridged wheel, [ADR 0031](decisions/0031-shoes-on-the-big-wheel.md); [ADR 0024](decisions/0024-real-clothes-on-the-rack.md), window light in its WebGL wall, [0026](decisions/0026-you-move-the-clothes-answer.md); and `Looks.module.css` and its scene, the haze at the feet of the hills, [ADR 0042](decisions/0042-people-in-the-clothes-open-the-home.md).)
4. Garment images are never tinted, filtered, vignetted or overlaid.
5. Commerce is plain DOM (size, colour, price, stock, Add to Bag, WhatsApp, payment notes, legal). Never in the canvas.
6. Three.js / R3F / GSAP-scene code only in `src/scenes/`. UI talks to it via `src/scenes/engine/store.js` and the router.
7. AI makes rooms, light, rails, tables, doors. **Never a garment.** Garments are real photos, cut out and composited by code.
8. Reduced motion, Save-Data, weak GPU, blocked WebGL and no-JS each get a beautiful, fully shoppable result.
9. Secrets never gate commerce or information.
10. Verify every dependency live and pin exact versions (`research/deps/<pkg>.md` first).

## Product rules

- One piece per viewport. On 390×780 the garment is ≥ 546px tall **and** price, sizes, Add to Bag, WhatsApp and the COD note are visible without scrolling (tested).
- No identical card grids. Use the layout vocabulary: `rail`, `offset-5-7`, `offset-3-9`, `cut`, `detail-strip`, `index`.
- Prices: NPR, tax-inclusive, `INCL. VAT` (a shop without VAT shows the bare price, Q13), decimal strings, formatted by `lib/npr.js`, never summed on the client. The server quote is the authority.
- Copy: short, specific, EN + NE. Banned phrases fail CI. Devanagari: no letter-spacing, no uppercase, no italics, line-height ≥ 1.7.
- Motion: 140 / 280 / 900 ms (+1600 ms thresholds). No bounce, confetti or marquee.
- Light: one raking key from the left; composited shadows fall right.

## Code rules

- Pages get data only from `src/lib/api-server.js` (server-only), which returns DTOs from `src/lib/contracts.js`. Never use raw backend JSON in components.
- Drivers (`src/lib/backend/{fixtures,erp,storefront}`) whitelist fields. Never expose cost, on-hand, reserved or warehouse names. Cap `available` at 10.
- After changing a driver, run it on the real backend: `npm run sandbox`, `npm run test:sandbox` ([ADR 0025](decisions/0025-working-on-the-real-backend.md)). Uploaded photos are served from `/media/` on the store's own address.
- Buying happens on the site first: Add to Bag and Buy now, with WhatsApp as the small button ([ADR 0035](decisions/0035-buy-on-the-site-first.md)). Real orders need the `storefront` driver ([ADR 0033](decisions/0033-orders-on-the-site-and-one-backend.md)); `fixtures` has a demo checkout that orders nothing. The older `erp` driver is read-only; there, and without JavaScript, orders go to WhatsApp in a message that matches the ERP's sales order form ([ADR 0027](decisions/0027-bar-bag-visit-and-orders-the-erp-can-take.md)).
- Parcels are booked in the admin app through `apps/shipping` ([ADR 0034](decisions/0034-parcels-by-courier.md)). Courier keys live only in the backend's `.env`, and they are live: never book, or ask for a pickup, to test. The sandbox has its own courier.
- Paying by Fonepay QR, or only the delivery fee, is switched on per shop ([ADR 0038](decisions/0038-pay-by-qr-and-the-delivery-fee-first.md)). Merchant keys live only in the backend's `.env`; only the backend decides that an order is paid. The sandbox has its own Fonepay.
- Checkout asks for one of the courier's areas and an optional map pin ([ADR 0036](decisions/0036-the-couriers-areas-and-a-pin.md)). Tests and scripts must answer for `tile.openstreetmap.org` themselves: its rules allow no robots.
- After changing checkout or an owner screen, run it in a browser on the real backend: `node scripts/sandbox/checkout.mjs`, `node scripts/sandbox/admin.mjs`, `node scripts/sandbox/money.mjs`, `node scripts/sandbox/platform.mjs`.
- The admin app has two areas behind one sign-in page: `/platform` (all shops, for whoever runs the platform) and `/app` (one shop) ([ADR 0040](decisions/0040-one-sign-in-two-areas.md)). What only the platform may do goes in `/platform`, never behind a condition in a shop's page.
- Cached fetches are tagged `${host}:<tag>`. Stock, quote, OTP and orders are always `no-store`.
- Small modules, one responsibility, JSDoc on every export. The folder decides where code goes (ARCHITECTURE.md §3).
- Scenes: Scene Charter first; dispose everything on unmount; evict rooms more than 2 hops away.
- Accessibility is part of done: skip link, real buttons behind hotspots, 44px targets, visible focus, aria-live for stock and room changes, 7:1 body contrast.
- Owner-changeable things are data (backend), never code. If onboarding a store needs a code change, stop and redesign.

## How to behave

- Read before writing; search before assuming a backend field exists (open the model in `../clothing/backend/apps/`).
- If a request breaks the law: say so, name the rule, propose the closest lawful alternative, and wait.
- If unsure whether something helps the garment or the sale, it doesn't ship.
- Non-obvious choice → ADR in `decisions/`.
- Report honestly: what you built, what you measured (paste numbers), what you did not verify.
- Never commit `.env*` or credentials. Don't install packages without the research note.
- Do not generate scroll-story assets without an approved scenario Bible (`story/scenarios/<id>/BIBLE.md`) and a row in `story/APPROVALS.md`.
- A store's home story is **store data** (`world.story`, [ADR 0020](decisions/0020-home-story-per-store.md)): **scenario B, The Shutter** ([ADR 0009](decisions/0009-build-scenario-b-shutter.md)) is the default and the one generation is planned for (creative source of truth `story/scenarios/B-shutter/`); **scenario A, The Gallery** ([ADR 0019](decisions/0019-scenario-a-gallery-demo.md)) is built from code only (three.js room, baked T0 stills, no generated assets, so no spend and no Bible row). Don't generate assets for A. **The Rack** (`c-rack`, [ADR 0023](decisions/0023-rack-home-and-colour.md), [0024](decisions/0024-real-clothes-on-the-rack.md)) is Closet Nepal's home: it opens with a line of people photographed in the shop's clothes, walking up one by one before a rising sun, the room taking its colour from what the one in front wears, with what it is, what it costs and the way to have it beside them (`src/scenes/looks/`, [ADR 0042](decisions/0042-people-in-the-clothes-open-the-home.md), [0044](decisions/0044-the-opening-sells.md)); a shop with fewer than five such photos opens with a closet of its own stock (`src/scenes/closet/`, [ADR 0041](decisions/0041-the-closet-hero.md)). Both are CSS 3D, drawn by three.js where there is a GPU. The shop's logo mark is its own data (`brand.mark`), no address carries a "#", and every kind of clothes has a page, `/shop/<kind>`, beside `/shop` and `/delivery` ([ADR 0043](decisions/0043-a-logo-and-an-address-for-everything.md)). Then one rail per kind of garment, real cut-out photos (`scripts/samples/hang.py`) hung by code, nothing drawn or generated. A garment photographed from both sides has a Front | Back switch; a back is never made up ([ADR 0029](decisions/0029-front-and-back-you-can-see.md)). Shoes ride a big wheel, laid out from the founder's video, `src/scenes/orbit/` ([ADR 0031](decisions/0031-shoes-on-the-big-wheel.md)); bags, hats and belts stand on a round table that turns, `src/scenes/table/` ([ADR 0030](decisions/0030-what-cannot-hang-stands.md)); both use standing cut-outs, `scripts/samples/stand.py`. Keep both engines data-driven (stations, plates, beats, copy from manifests and world data). Scenario agents live in `.claude/agents/`.
