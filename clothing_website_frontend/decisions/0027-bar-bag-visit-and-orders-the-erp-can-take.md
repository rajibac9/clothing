# 0027: The bar, the bag and the visit page on the rail, and orders the ERP can take

- Status: Accepted. Extends [0026](0026-you-move-the-clothes-answer.md). Amends [0023](0023-rack-home-and-colour.md): on
  the Rack's stores the bar stays in reach on inner pages.
- Date: 2026-12-28
- Deciders: founder ("go ahead and make a navigation bar little better"; "is only order is whatsapp … in backend, if yes
  go for it, whats in the backend aligned"), engineering

## Context
The bag was a list of text, half the visit page was blank, and the bar said only "Shop, Visit, Bag 0". Inner pages lost the
bar as soon as you scrolled. The founder also asked whether ordering by WhatsApp is all the backend has.

**What the backend has:** sales orders, but only for logged-in staff. There is no public order endpoint, no shopper phone
check, no source or channel field, no idempotency key, and only a mock payment provider. So a website can't place an order
there safely today, and WhatsApp stays the way to order (CLAUDE.md: the `erp` driver is read-only; checkout UI waits for the
`storefront` driver). What a website can do is send a message the staff can enter without asking anything back.

## Decision
- **Shop opens the kinds, hung on a bar.** A native popover, so it works without JavaScript. The same small rail
  (`KindsRail`) is the way out of an empty bag and is on the visit page.
- **The bar stays at the top on inner pages.** The home keeps its kinds nav there instead. Visit says "Open until 19:30" or
  "Opens 10:00" by the shop's clock. An empty bag shows no number.
- **The bag hangs.** Each piece is on its own length of bar, the order beside it. On a phone the send button stays at the
  thumb.
- **Choosing a delivery area** shows its fee, days and how you pay, from the owner's own zones. The server adds it up. This is
  not checkout: no name, phone or address is asked for or stored on the site.
- **The WhatsApp message matches the ERP's sales order form:** item code (SKU), delivery area and fee, name and address to
  fill in, and a reference such as `W-7K3QD` for the ERP's "Customer reference", which its order list can search. The
  reference changes only when the bag does, so a message sent twice is seen to be one order.
- **The visit page** has where on one side and when on the other, the week drawn as lengths of the bar with today marked.
  A shopfront photo takes that side once the owner adds one.
- **The rail's motion loads after the page** (`run-rail.js`), so it no longer competes with the first photo.

## Considered
- *Creating the sales order from the site with the service account.* It would give a public page write access to the ERP
  with none of the checks above, so anyone could fill it with false orders.
- *Asking for name and address on the site.* The shop needs them in the chat anyway, and the site has nowhere safe to keep them.

## Consequences
- Staff still enter the order by hand. BACKEND_UPGRADE 1.4 and 1.5 remove that step.
- The reference is kept in the shopper's browser. Two bags could share one by chance (1 in about 28 million).
- The home's JavaScript is 146.4 KB of 150 KB (was 149.7).

## Evidence
On the real backend in the sandbox, `scripts/sandbox/journey.mjs` files a sales order using only the message, finds it by its
reference, and the ERP's total equals the one the shopper saw. Tests: `tests/e2e/bar-bag-visit.spec.js`,
`tests/unit/money-bag.test.js`, `tests/unit/npr-whatsapp.test.js`. **Not verified:** a real phone, or a real shop's staff.
