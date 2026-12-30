# Architecture

The dedicated design for `clothing_website_frontend`: the public storefront
the specs call "fashion-space". Read [../README.md](../README.md) first for
the one-page orientation.

---

## 1. System context

```
 Shopper phone (Nepal 4G)
        │  HTTPS
        ▼
 ┌──────────────────────────── clothing_website_frontend (Next.js App Router, JS + JSDoc) ─────────────────────────────┐
 │ src/proxy.js: normalise host, reject unknown hosts, rewrite /path → /<host>/path (ADR 0010)                          │
 │ Server Components: render rooms, commerce DOM, legal, all text  ──►  src/lib/api-server.js ──► driver (§BACKEND)     │
 │ Route handlers: /api/storefront/[...path] (BFF, allow-listed)  /api/revalidate (HMAC)                                │
 │ Client islands: buy panel, bag, stock refresh, scroll engine, 3D (lazy)                                              │
 └───────────────────────────────────────────────┬──────────────────────────────────────────────────────────────────────┘
                                                 │ server-to-server only
                                                 ▼
                         clothing/backend (Django)   — ERP API today, apps/storefront later
                                                 │
                         PostgreSQL (row-level tenancy) · media (local → CDN)

 Owner ──► clothing/clothing_admin_frontend (ERP admin) ──► same backend. The owner never touches this repo.
```

Single source of truth for catalogue, stock, prices, legal identity and
locations: **the backend**. This repo holds the *engine* (code), *archetypes*
(design recipes as data) and *generated environment assets* (scroll-story
frames and plates). A store's own choices live in backend data.

## 2. The three layers of every screen

```
LAYER 3  DOM commerce + type   real HTML; prices, sizes, stock, Add to Bag, WhatsApp, legal. Complete on its own.
LAYER 2  DOM overlays          room labels, door buttons, hotspots (real <button>s anchored to 3D points), Plan
LAYER 1  World                 fixed, behind everything, aria-hidden, pointer-events: none
                               T2/T1: one persistent canvas   ·   T0: CSS plate stack   ·   no-JS: T0 still
```

Layer 3 must work with Layer 1 absent, blocked or broken. That is tested (§9).

## 3. Repository layout

```
clothing_website_frontend/
├─ CLAUDE.md                 rules for coding agents working here
├─ README.md                 orientation + quick start
├─ docs/                     this documentation set
├─ decisions/                ADRs (NNNN-title.md)
├─ research/deps/            one file per dependency, verified live before install
├─ research/fonts/           licence proof per font family
├─ story/                    scroll-story bible, keyframe approvals, clip manifests (see SCROLL_STORY.md)
├─ scripts/                  CI gates + asset tools (forbid, contrast, banned-copy, budget, plates, frames)
├─ public/assets/           the ONLY public static path (the proxy rewrites everything else)
│  ├─ fonts/                 subset WOFF2
│  └─ story/<story>/<dressing>/   approved frames + T0 plates
└─ src/
   ├─ proxy.js               host → known store → rewrite to /<host>/… (ADR 0010)
   ├─ app/                   routes only: compose sections/features, fetch via api-server
   │  ├─ [site]/layout.jsx   ROOT layout per store host: world → token <style> + clock script → providers
   │  ├─ [site]/page.jsx                  Foyer        /
   │  ├─ [site]/collection/[slug]/        Gallery      /collection/[slug]
   │  ├─ [site]/piece/[slug]/             Plinth       /piece/[slug]
   │  ├─ [site]/atelier/                  Atelier      /atelier
   │  ├─ [site]/shop/, shop/[kind]/        the shop       /shop, /shop/jackets (ADR 0043)
   │  ├─ [site]/delivery/                 the shop       /delivery
   │  ├─ [site]/visit/                    Street       /visit
   │  ├─ [site]/bag/                      Counter      /bag
   │  ├─ [site]/back-room/                Back Room    (unlisted, noindex)
   │  ├─ [site]/{robots,sitemap}.js       per-host (root public/ files would be shadowed by the rewrite)
   │  ├─ global-not-found.jsx             unknown host / unmatched route (server-rendered 404)
   │  └─ api/{storefront/[...path],revalidate,health/catalog}/route.js   (not rewritten; resolve host via lib/host.js)
   ├─ scenes/                ALL Three.js / R3F / GSAP-scene code. Nothing outside imports three.
   │  ├─ engine/             store.js, tier.js, scroll.js, WorldLayer.jsx, WorldCanvas.jsx, PlateStage.jsx,
   │  │                      SequenceBackdrop.js, RouterBridge.jsx, travel.js, useProjectedAnchor.js
   │  ├─ composite/          GarmentPlane (cut-out + agreeing shadow), station placement
   │  └─ rooms/              per-room station tables + rails
   ├─ sections/              editorial DOM (CoverHero, LookSequence, Intermission, DetailStrip, StoreInfo …)
   ├─ features/              commerce DOM (product/BuyPanel, bag/, checkout/, search/, whatsapp-order/)
   ├─ secrets/               engine, registry, ledger (all optional, all additive)
   ├─ worlds/                schema.js (validateWorld), copy.js, stories/b-shutter/ (dressings as data), fixtures/*.json
   ├─ lib/
   │  ├─ api-server.js       the only data door (server-only)
   │  ├─ api-client.js       browser → /api/storefront/* (stock, quote, OTP, place)
   │  ├─ contracts.js        DTO typedefs
   │  ├─ backend/{fixtures,erp,storefront}/   drivers
   │  ├─ host.js (Host header → store host)  sites.js (known hosts per backend mode)
   │  ├─ npr.js (lakh grouping by hand)  whatsapp.js  hours.js (UTC+05:45)  clock-script.js (≤ 1 KB pre-paint)
   │  ├─ contrast.js  i18n.js
   ├─ ui/                    primitives: Frame, Type, Price, Button, Tick, Plan, VisuallyHidden
   ├─ messages/{en,ne}.json  interface strings (store copy lives in backend data)
   └─ styles/                tokens.css (structure), grid.css, base.css, print.css
```

Import rules (lint-enforced with `no-restricted-imports`):

| From | May import | Must not import |
|---|---|---|
| `app/`, `sections/`, `features/`, `ui/` | `lib/`, `ui/`, and `scenes/index.js` only: its public API (`WorldLayer`, `PlateStage`, `Station`, `store`). The WebGL canvas is reachable only through a dynamic import inside `WorldLayer` | `three`, `@react-three/*`, `gsap`, any deep path into `scenes/` |
| `scenes/` | `three`, R3F, GSAP, `scenes/**`, `lib/contracts.js` | `features/`, `sections/` |
| client components | `lib/api-client.js` | `lib/api-server.js`, `lib/backend/**` (`server-only` guard) |

## 4. Request lifecycle (one page view)

1. **`src/proxy.js`** normalises the host (lowercase, strip port and trailing dot, `www` → 308 apex), rejects hosts this deployment does not serve (404), and rewrites `/path` → `/<host>/path`. The host is a route segment, not a header, so store pages stay static and cacheable per host (ADR 0010).
2. **Root layout** `app/[site]/layout.jsx` (server) calls `getWorld(params.site)` (`'use cache'`, tag `${host}:world`). The world is validated.
   It injects `:root{--ground…;--ink…;--stone…;--earth…}` and the ≤ 1 KB clock script (sets `data-shop`, `data-sky`) inline in `<head>`. No flash, no client fetch.
   `lang`, `data-archetype` and the canonical URL are set here.
3. **Route page** (server) fetches its data (`getPiece(slug)` etc., tagged per host) and renders Layer 3 completely:
   title, price, sizes, stock status at render time, legal footer.
4. **HTML streams.** The LCP element is the T0 hero plate or the garment image. It is preloaded with explicit dimensions.
5. **After idle**, `tier.js` decides T0/T1/T2 once per session. If it chooses T1/T2, the 3D chunk loads lazily and cross-fades in on a frame where the camera matches the T0 still.
6. **Client islands hydrate:** the buy panel refreshes stock (`no-store`), and the bag count appears.

## 5. Layer 1: the world engine

The master prompt (§7) and the spec (§4, §8) are combined into one engine.
The details and the open risks are in [decisions/0003](../decisions/0003-hybrid-scroll-story-engine.md).

```
                 scroll (native; Lenis optional, see ADR 0003)
                          │
                          ▼
              scenes/engine/store.js   { progress, room, station, tier, reduced, pointer, tilt, clock }
                          │
       ┌──────────────────┼────────────────────────────────┐
       ▼                  ▼                                ▼
  T0 PlateStage       T1/T2 WorldCanvas                Layer 2 anchors
  approved keyframe   ├─ SequenceBackdrop: generated   (door labels, hotspots
  stills split into   │  environment frames drawn by   as DOM buttons)
  3–6 depth plates,   │  progress (AI rooms, light,
  CSS perspective,    │  rails, doors; never garments)
  ≤ 450 KB, 0 three   ├─ GarmentPlanes: real cut-out
                      │  photos composited by code at
                      │  "stations", shadow falls right
                      └─ runtime light: night tint and festival
                         light on the backdrop only
```

- **AI makes the place; code places the garment.** Generated frames contain rooms, light, rails, tables and doors. Every garment is a real photo, cut out, placed by code at a *station*: a held point in the clip where the camera is still. A station records the calibrated floor line, scale and light direction, so the composited garment and its shadow agree with the room.
- **Garments appear at holds, never mid-dolly.** Camera moves happen between stations, with garments off stage or on hard cuts. This avoids matching a 3D camera to a generated clip mid-motion, which is the riskiest part of the hybrid.
- **Runtime, not video:** night tint (Asia/Kathmandu clock), open/closed sign, live stock, prices, festival light, secrets. Tints apply to the backdrop layer only, never to a garment.
- **The loop:** the last frame of the journey equals the first, so the scroll story can wrap.
- **Disposal:** rooms more than 2 hops away are evicted; textures, geometries, materials and image bitmaps are disposed on unmount. Heap after 10 room trips must stay within +15 MB.

### Tier matrix

| | T2 realtime | T1 reduced | T0 baked |
|---|---|---|---|
| Who | capable GPU, no constraints | mid GPU, battery saver, mobile default | weak GPU, Save-Data, slow network, WebGL blocked, reduced motion, no-JS |
| Backdrop | 1600w frames, full density | 960w frames, half density | approved keyframe stills as depth plates |
| Garments (ADR 0007) | DOM `<img>`; canvas draws a real-time alpha shadow | DOM `<img>`; baked shadow | DOM `<img>` + separate shadow plate (no CSS filter on the garment) |
| DPR / fps | ≤ 1.5 / 60 | ≤ 1.1 / 30 cap | n/a |
| Three.js bytes | lazy chunk ≤ 400 KB gz | same chunk | **0** |
| Downgrade | fps < 24 for 2 s → T1 | fps < 24 for 2 s → T0 | n/a |

Tier is decided once per session. Downgrades are allowed; upgrades are not. Switching is never shown as a "mode".

## 6. Layer 3: commerce (boring on purpose)

- Server-rendered. The piece page is shoppable with JavaScript limited to the buy panel island. With no JS, a WhatsApp order link and the full information remain.
- The [390×780 Plinth budget](DESIGN_SYSTEM.md#4-the-390--780-plinth-budget-the-massive-product-contract) is a contract with a test.
- **Order intent paths, in order of availability:**
  1. `WhatsApp order` on the piece: prefilled message with piece, size, colour, price, link. Works in every mode, today.
  2. `Bag → Send on WhatsApp`: the whole bag as one message. Works in every mode, today.
  3. `Bag → Checkout`: phone + OTP, landmark address, COD/wallet, server quote. **Only with the `storefront` driver.** Hidden otherwise, never half-working.
- Bag: `localStorage` (`fs:bag:v1`), `useSyncExternalStore`. It is a convenience, never an authority. Price and stock are re-checked by the server quote.
- Legal block on every page footer and at the counter: seller legal name, PAN/VAT, electronic-invoice notice, 7-day refund policy, complaint contact.

## 7. Rooms and routing

Every room is a real URL. Navigating changes the URL and moves the camera; it
never reloads the world. Layer 1 lives in `(world)/layout.jsx`, so it persists
across navigations. `RouterBridge` maps pathname → room → `travel()`. The menu
is a numbered room index (the word "Menu", no hamburger), plus a Plan (SVG floor
plan). Walk mode and the Back Room come in later phases and are never required.

## 8. Internationalisation

- Locales `en` (default, unprefixed) and `ne`. Library choice is verified live (ADR pending, `research/deps/`).
- Interface strings in `src/messages/`. Store copy (taglines, notes) comes from backend data with `_ne` variants.
- `:lang(ne)` CSS applies the Devanagari rules automatically.
- Prices default to Latin digits; a store may opt in to Devanagari digits for display.

## 9. Failure behaviour (designed, tested)

| Condition | Result |
|---|---|
| JS disabled | T0 still home, full catalogue, WhatsApp order links, legal info |
| WebGL blocked / context lost | T0, no console errors, no blank areas |
| `prefers-reduced-motion` | T0 or still frame plus user-initiated movement; 200ms fades |
| Save-Data / slow-2g/2g | T0, no prefetch beyond the next room |
| Backend down | Last ISR page served; stock line says "Ask us on WhatsApp for stock"; checkout hidden |
| Stock fetch fails | Render-time status kept, marked "as of" time; never shows a fake "in stock" |
| Piece unpublished / missing | the unfinished room (`not-found`) with a way back and WhatsApp |
| Ecommerce disabled | quiet closed state with visit and contact info |

## 10. Budgets (CI-enforced, measured on the reference device)

LCP ≤ 2.2 s on Slow 4G · CLS ≤ 0.02 · INP ≤ 150 ms · pre-3D JS ≤ 150 KB gz ·
3D chunk ≤ 400 KB gz · T0 plates ≤ 450 KB · home scene assets ≤ 1.5 MB ·
fonts above fold ≤ 60 KB · heap +≤ 15 MB after 10 room trips.
Hard-fail thresholds: spec §15.2. "Measure first, then claim."
