# What exists already (2026-12-28), for anyone researching ideas

A public clothing storefront for small shops in Nepal (one deployment, one store per host). Demo catalogue: 52 pieces; a real shop
will have 50 to 500. Shoppers: mostly cheap Android phones on 4G; orders by WhatsApp, cash on delivery.

## Stack (fixed unless something is critical)
Next.js 16.5 App Router (Cache Components, View Transitions), React 19.3, JavaScript with JSDoc types, plain CSS modules, three 0.187 (only
on some homes; the clothes rail uses its own small WebGL2 cloth code). Five runtime dependencies in total. Playwright, Vitest, axe, sharp.
JavaScript budget 150 KB gzip a page; the home page uses 146.8, so a new home feature must be lazy or tiny.
Backend: Django + DRF + Postgres ERP (no Redis, Celery, CDN, search engine or public shop API yet). The site reads it server-side, read-only. The
frontend team cannot change the backend, only ask. The ERP already has: products, variants, attributes, categories, brands, stock, customers,
loyalty, promotions/coupons, sales orders, returns, payment methods/providers/webhooks, reports (top products, sales by size and colour).

## Built
- Home "the Rack": a rail per kind of garment; real cut-out photos as WebGL cloth that swings, turns front/back on its hanger, window light by
  the hour; drag, flick, keys. Bags and hats on a turning stone table. Sports shoes on a big wheel turned by a ridged dial.
- Two other homes (a shutter that opens onto a shop; a gallery walk), chosen per store as data.
- Piece page: garment in 3D, Look closer (zoom), front/back, fabric, care, size chart if given, delivery table, returns, "Also on this rail".
- Collections, visit page (address, hours, open now, map link), bag, order the bag on WhatsApp/Viber with a complete message.
- Live stock per size ("few left", "gone"), one-size handling, colour names and dye hex per piece.
- Garment carries from rail to its page and back (View Transitions). SEO titles, JSON-LD, sitemap, share cards.
- No-JS, reduced motion, Save-Data and no-WebGL versions of everything; axe-clean; 516 unit and 200 browser tests.
- LCP 1.1-2.1 s on simulated slow 4G; CLS about 0.

## Not built
Search, filters, sort, favourites, recently viewed, compare, size finder, outfits/"goes with", recommendations, reviews, accounts, order tracking,
checkout on the site (needs backend), coupons shown, back-in-stock notice, Nepali interface (only names and some labels), analytics, installable app.

## House rules a proposal must respect (or say plainly which one it asks to change)
- Four colour tokens a store; no colour per section; colour comes from the clothes. The owner now asks for "a little more colourful".
- Garment photos are never tinted, filtered or covered, and never AI-made or altered. AI try-on that repaints clothes breaks this.
- No product-card grids. No glow, glass, decorative gradients, bounce, confetti or marquee.
- Price, size, stock, Add to Bag, WhatsApp are normal HTML, never in a canvas. Works without JavaScript.
- Never take over vertical scrolling. 44 px touch targets. No fake urgency, no dark patterns.
- New package only when critical; exact version, checked licence. Owner-changeable things are data, never code.
