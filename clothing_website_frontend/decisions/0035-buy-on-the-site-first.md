# 0035: Buying happens on the website first; WhatsApp is the small button

- Status: Accepted. Amends [0027](0027-bar-bag-visit-and-orders-the-erp-can-take.md) and [0033](0033-orders-on-the-site-and-one-backend.md).
- Date: 2026-12-29
- Deciders: founder ("we are ecommerce, the buy should be taken from website mainly"), engineering

## Context
Checkout was built, but a shopper could miss it: every piece offered "Order on WhatsApp" as its main button, an area without cash on delivery could
only be ordered to on WhatsApp, and the demo shop, the one opened every day, had no checkout at all.

## Decision
- **Every piece has Add to Bag and Buy now.** WhatsApp (or Viber) is a 44 px icon beside them, with the same accessible name as before. Buy now puts the
  chosen size in the bag, unless it is already there, and opens the checkout with the whole bag.
- **The bag has one main button, Checkout, for every area.** "Or send the bag on WhatsApp" is a link under it.
- **Where the shop takes no cash at the door, the shopper pays before delivery** (`advance`). They order on the site and pay nothing there; the shop calls
  and says how to pay. No parcel can be booked until the whole amount is recorded on the sales order.
- **The demo shop has a working checkout** (`src/lib/backend/fixtures/checkout.js`). Its code is always 123456 and is shown on the page, no email goes
  out, orders are kept in memory, and the order page says nothing was really ordered.
- **Unchanged:** without JavaScript, and with the read-only `erp` driver, WhatsApp is still the main button, because there it is the only way to order.
  A paused shop still shows "Ask the shop on WhatsApp".

## Consequences
- Staff must record the advance payment on the sales order (the order → Record Payment). Until eSewa is live, that is by hand.
- A shop that wants cash on delivery everywhere switches it on per area, in the admin app's Website page.
- The law that WhatsApp stays in sight on a phone still holds, as an icon.

## Evidence
See `tests/e2e/buy.spec.js` (phone and desktop, with an accessibility check), `tests/unit/demo-checkout.test.js`, and in the backend
`apps/storefront/tests/test_checkout.py` and `apps/shipping/tests/test_shipping.py`.
