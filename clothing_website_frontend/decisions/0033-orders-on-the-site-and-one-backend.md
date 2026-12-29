# 0033: Orders on the site, and a backend built for it

- Status: Accepted. Replaces the "backend is somebody else's" part of [0012](0012-frontend-phases-not-blocked-by-backend.md) and the "erp is all there is" part of [0025](0025-working-on-the-real-backend.md). [0017](0017-database-per-shop.md) (a database per shop) is not adopted now.
- Date: 2026-12-28
- Deciders: founder (ten answers), engineering

## Context
The site could only read the ERP with a staff login and send orders to WhatsApp. The founder now owns the backend too, and answered the
ten questions that decide its shape.

## Decision

| # | The founder's answer | What was built |
|---|---|---|
| 1 | No real shop data yet | Tables changed freely; migrations still run forwards on a full database |
| 2 | One shared database for now | Every row still names its shop. A shop that wants its own gets a separate installation |
| 3 | One server; photos in cloud storage | One Django, one worker process, no Celery or Redis. Cloud photos: not built yet |
| 4 | Order on the site, WhatsApp second | `/checkout` and `/order/<id>`; the bag offers both, in that order |
| 5 | Cash on delivery now, eSewa later | eSewa is shown, disabled, "Coming soon" |
| 6 | Codes by email only | A six-digit code. It proves the email, **not the phone**, so staff call before they confirm |
| 7 | Prices always include 13% VAT | New products are tax-inclusive; a shop without VAT still works (Q13) |
| 8 | The website sells from one place | `commerce.warehouse_id`, else the default warehouse. An unconfirmed cash order holds stock for 24 hours |
| 9 | A courier's own system | Nepal Can Move: documented API, rates and webhooks. Pick N Drop publishes none we could find. Built since: [0034](0034-parcels-by-courier.md) |
| 10 | The owner runs the website from the admin app | Pages for orders, website settings and photos; "All Shops" for whoever runs the platform |

### How the pieces talk
- The site proves which store it is with that store's key (`Authorization: StoreKey <key_id>:<secret>`, `X-Store-Domain`), never a staff login.
- The backend sends finished contract shapes. The site still names every field it takes, so a new one can't leak onto a page.
- The total the shopper saw goes with the order. If it has changed, nothing is ordered and the new total is shown.
- One `key` per checkout: a double tap or a lost answer is still one order.
- An owner's change is queued with the change itself, and the worker tells the site. The site refreshes **twice, five seconds apart**: a page already being rebuilt has
  read the old data but is dated when it finishes, so it would pass for new and stay wrong for up to five minutes.
- `/order/<id>` shows what was ordered and what to pay, and no name, phone or address: a link gets forwarded.

### In the admin app
Its query cache does not name the shop, so opening another shop could show, or save, the last one's data for 30 seconds. Switching shops now takes the
pages off screen and empties the cache first.

## Consequences
- Fake phone numbers cost a phone call. SMS codes would fix that, and cost money.
- The delivery area is what the shopper picked; it is not checked against the district they typed. Staff check on the call.
- The limit on emailed codes trusts exactly one proxy in front of the site. Adding a CDN needs `shopperAddress` in `src/lib/checkout-request.js` changed.
- The admin app and the API must share a parent domain (`admin.x.com`, `api.x.com`), or browsers withhold the login cookie.
- `storefront_worker` must be running, or emails, expired holds and page refreshes stop.

## Evidence
- Backend: 1,783 tests pass.
- On the real backend, in a real browser: ordering (`scripts/sandbox/checkout.mjs`) and the admin screens (`scripts/sandbox/admin.mjs`), with axe on every new page.
- An owner's change was on the page in 3.1–3.7 s, six times out of six. With the second refresh, a signal sent during a rebuild was caught within 5.8 s (four of four).
- **Not verified:** real email delivery, a real server, a real phone, load.
