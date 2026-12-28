# 0025: Everything works on the backend we have

- Status: Accepted. Extends [0004](0004-backend-drivers.md), [0010](0010-host-as-route-segment.md), [0024](0024-real-clothes-on-the-rack.md).
- Date: 2026-12-27
- Deciders: founder ("make everything working correctly that will … align backend … robust and efficient … each and
  every component working"), engineering

## Context
The `erp` driver had only ever met a stand-in written from the serializers. The Rack read local files. Nobody had seen
the shop on the real Django backend, with the owner's uploads, or with that backend slow or down.

## Decision

**A real backend to test on.** `npm run sandbox` runs the unmodified `../clothing/backend` against a throwaway
PostgreSQL cluster in `.sandbox/` (git-ignored; ports 5544 and 8044; generated passwords). It writes nothing in the
backend folder. `npm run test:sandbox` changes prices, stock and photos through the ERP's own staff API and checks what
a shopper sees.

**Photos on the shop's own address.** `/media/*` streams from `MEDIA_ORIGIN` (`src/lib/media-proxy.js`): images and
clips only, this tenant only, cached for good because the backend never reuses a file name. WebGL needs same-origin
textures; the ERP's address stays private. Next's resizer makes the phone sizes, so an owner uploads one cut-out. With
no shadow file, the wall shadow is a blurred 48 px copy of that cut-out: a shadow behind it, never an effect on it (law 4).

**The driver keeps the shop open.**
- Catalogue, settings and category answers are shared for 60 s. When the ERP fails, the last good answer is used and it
  is asked again after 10 s. Page caches add their own last good copy.
- Live stock is never served from a cache. If it can't be read the dock says so and WhatsApp still works.
- At most 6 catalogue and 12 stock calls run at once. A list page asks for its stock in one request (12 pieces at most).
- A category includes its sub-categories. Sizes run smallest to largest, not in SKU order.
- A product with no sizes set up can't be ordered, so it is hidden with a reason in the health report.

**Owner data already in the ERP is used first.** Description, fabric and fit attributes fill gaps in
`metadata.storefront`. The garment kind comes from `metadata.storefront.kind`, then the name, then the category.

**Changes show in seconds, if the backend calls.** `POST /api/revalidate` is built and signed
([BACKEND_UPGRADE 1.2](../BACKEND_UPGRADE.md)). It marks pages stale rather than deleting them, so an outage right
after a change can't close the shop. Without a call, pages refresh every 5 minutes.

**The store's switches work.** `EcommerceSettings.enabled = false` pauses ordering and leaves the shop readable. A shop
that isn't VAT-registered shows the bare price, because `INCL. VAT` would be untrue there.

**Found and safe.** Canonical links, sitemap, robots, product data for search, link previews and a store icon come from
store data. Demo stores are `noindex`. Every page sends a content security policy. `/gallery`, `/studio` and `/rack`
are previews and exist only on demo stores.

**A wrong address is a real 404.** The proxy sends any path no store has to `global-not-found.jsx`. A page inside the
store layout can't do this reliably: its cached status wins over the proxy's, and `notFound()` there is blank without
JavaScript.

## Consequences
- The site's server carries photo traffic until there is a CDN. Resized copies are cached on its disk.
- With several site servers, each keeps its own 60 s memory, and a refresh call reaches only the one that receives it.
  Run one per store, or give Next a shared cache, before scaling out.
- `INCL. VAT` is the price label (founder, 2026-12-27). A shop with tax switched off shows the bare price: the first
  build said `FINAL PRICE` there, which was one label too many (Q13).
- A missing piece or collection still answers 200 with `noindex` (Q14). It is readable without JavaScript.
- On-site checkout, OTP and payment still wait for BACKEND_UPGRADE P1. Orders go through WhatsApp.

## Evidence / verification
Run on 2026-12-27 against the real backend (38 products, two warehouses, photos uploaded through the ERP):

- `npm run test:sandbox`: 7 of 7. `scripts/sandbox/journey.mjs`: every step passes, on a database made from scratch.
- A price changed in the ERP is on the page 2.6 s after the refresh signal.
- Backend stopped for 5.5 minutes (longer than the page cache): home, piece, collection and visit pages still open.
- Empty catalogue, no photos at all, and ordering switched off: no error, broken image or sideways scroll at 390 and 1280 px.
- `scripts/probe-payload.mjs` with the real warehouse names, cost, on-hand and reserved fields and the ERP's address: nothing leaks.
- Playwright 125 passed, 0 failed (124 skipped: written for the other device or store). Unit tests 423 passed.

Desktop Chrome with the processor slowed 4× and slow 4G (1.6 Mb/s, 150 ms), one run each; the target is LCP ≤ 2.2 s, CLS ≤ 0.02:

| | LCP | CLS | Downloaded |
|---|---|---|---|
| Phone home | 1.84 s | 0.007 | 845 KB |
| Phone collection | 1.02 s | 0.001 | 649 KB |
| Phone piece | 1.45 s | 0.011 | 453 KB |
| Desktop home | 1.29 s | 0.001 | 612 KB |

Not verified: a real phone, a production server, several site servers at once, a catalogue of hundreds of products.
