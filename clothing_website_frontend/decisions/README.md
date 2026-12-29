# Decisions (ADRs)

One file per non-obvious decision: `NNNN-short-title.md`. Never edit an
accepted decision's substance. Write a new one that supersedes it.

| # | Title | Status |
|---|---|---|
| [0001](0001-nextjs-app-router-javascript-jsdoc.md) | Next.js App Router, JavaScript + JSDoc | Accepted |
| [0002](0002-plain-css-no-tailwind.md) | Plain CSS with tokens, no Tailwind | Proposed |
| [0003](0003-hybrid-scroll-story-engine.md) | Hybrid engine: generated backdrop, code-composited garments | Proposed (prove in G1b) |
| [0004](0004-backend-drivers.md) | One data contract, three backend drivers | Accepted |
| [0005](0005-superseded-blueprint-items.md) | Blueprint items we do not copy | Accepted |
| [0006](0006-two-visual-scenarios-one-engine.md) | Two visual scenarios on one engine; choose after the site exists | Superseded by 0009 |
| [0007](0007-garment-is-dom-img-every-tier.md) | The garment is a DOM `<img>` on every tier (amends 0003) | Accepted |
| [0008](0008-home-byte-budget-and-frame-sizes.md) | What "home" budgets count; motion-frame sizes; 3.0 MB walk cap phone + desktop | Accepted |
| [0009](0009-build-scenario-b-shutter.md) | Build B (The Shutter); A stays on paper | Accepted |
| [0010](0010-host-as-route-segment.md) | The store host is a route segment (proxy rewrite + Cache Components) | Accepted |
| [0011](0011-eslint-10-without-eslint-config-next.md) | ESLint 10 without eslint-config-next; a11y via axe | Accepted |
| [0012](0012-frontend-phases-not-blocked-by-backend.md) | Frontend phases are not blocked by backend work | Accepted |
| [0013](0013-css-scroll-timelines-for-the-walk.md) | The walk runs on CSS scroll timelines; placeholder plates are inline SVG | Accepted |
| [0014](0014-m4-prep-before-g1b-evidence.md) | M4 prep may start before G1b device/shopper evidence; generation may not | Accepted |
| [0015](0015-gemini-platform-for-generation.md) | Scroll-story generation runs on the Google Gemini platform (closes Q2) | Accepted |
| [0016](0016-m5-prep-before-approved-masters.md) | M5 prep may start before approved masters; real plates may not ship | Accepted |
| [0017](0017-database-per-shop.md) | One PostgreSQL database per shop on one server (design) | Proposed (design only; backend not changed) |
| [0018](0018-licensed-stock-samples-for-demo-stores.md) | Demo stores use licensed stock photos and videos of real clothes (Pixabay); nothing is generated | Accepted |
| [0019](0019-scenario-a-gallery-demo.md) | Build a scenario A "Gallery" demo beside B, on its own route (`/gallery`, three.js room, DOM prints) | Accepted (demo; amended by 0020) |
| [0020](0020-home-story-per-store.md) | A store's home story is store data; the Gallery gets a T0 tier (baked stills) and becomes kalo-dhaago's home | Accepted |
| [0021](0021-studio-redesign.md) | The Studio: normal scroll, 3D props between sections, law 3 relaxed for it (preview at `/studio`) | Accepted (preview) |
| [0022](0022-rack-hero.md) | The Rack: a clothing rail in perspective with a swing tag, CSS and a small spring, no new packages (preview at `/rack`) | Accepted (preview, R1 of 5) |
| [0023](0023-rack-home-and-colour.md) | The Rack is the home, one rail per kind of garment; coloured walls from the same four tokens | Accepted (walls and drawings superseded by 0024) |
| [0024](0024-real-clothes-on-the-rack.md) | Real clothes on the Rack: cut-out photos hung as WebGL cloth over the CSS rail, one calm wall, Unsplash as a second photo source | Accepted |
| [0025](0025-working-on-the-real-backend.md) | Everything works on the real backend: sandbox, photos on the shop's own address, last-good answers, signed refresh, search basics | Accepted |
| [0026](0026-you-move-the-clothes-answer.md) | You move, the clothes answer: scroll as walking, cloth in waves, window light on the wall, cloth on the piece page, sticky kinds nav | Accepted |
| [0027](0027-bar-bag-visit-and-orders-the-erp-can-take.md) | The bar, bag and visit page on the rail; WhatsApp messages that match the ERP's sales order form | Accepted |
| [0028](0028-own-photos-and-all-the-way-round.md) | The store's own photos, and a garment that turns all the way round | Accepted |
| [0029](0029-front-and-back-you-can-see.md) | Front \| Back on the home rail and the piece page, with real front and back photos in the demo | Accepted |
| [0030](0030-what-cannot-hang-stands.md) | Shoes, bags, hats and belts stand on a round table that turns; one standing photo frame | Accepted; shoes moved to 0031 |
| [0031](0031-shoes-on-the-big-wheel.md) | Shoes ride a big wheel laid out from the reference video; piece pages opt out of the shared empty frame | Accepted |
| [0032](0032-found-faster-and-first.md) | Search titles and data from store data; the front photo first; extension marks wiped in development | Accepted |
| [0033](0033-orders-on-the-site-and-one-backend.md) | Orders on the site: email code, cash on delivery, WhatsApp second; the backend is ours to change; owners run the website from the admin app | Accepted |
| [0034](0034-parcels-by-courier.md) | Parcels go by Pick & Drop and Nepal Can Move, booked from the order; never twice, and never for real outside the live server | Accepted |
| [0035](0035-buy-on-the-site-first.md) | Buying happens on the website first: Add to Bag and Buy now, with WhatsApp as a small button; areas without cash on delivery pay before it is sent; the demo shop has a checkout | Accepted |
| [0036](0036-the-couriers-areas-and-a-pin.md) | The shopper chooses one of Pick & Drop's areas, which sets the fee, and can pin their door on an OpenStreetMap map; the pin goes to staff and the courier | Accepted |

## Template

```markdown
# NNNN: Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD
- Deciders: <names / roles>

## Context
What forces are at play. Link spec sections and evidence.

## Decision
What we will do, in one or two paragraphs.

## Consequences
What gets easier, what gets harder, what we must now watch.

## Evidence / verification
Measurements, links, or "to be verified in <gate>".
```
