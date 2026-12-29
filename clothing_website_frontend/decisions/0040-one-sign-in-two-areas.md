# 0040: One sign-in page, two areas: the platform's own, and a shop's

- Status: Accepted. Moves the platform's part of [0037](0037-the-riders-cash.md) out of the shop's Courier Cash page.
- Date: 2026-12-29
- Deciders: founder ("the login is same portal but super admin got their own different views and all admin (owner of shop) get their usable component"), engineering

## Context
A platform admin landed inside the first shop, with that shop's menu and an extra line "All Shops". Nobody could tell whether a screen was about one shop
or all of them, a shop could only be made by a programmer, and nothing said who of the platform's people had been in a shop.

## Decision
- **One sign-in page.** A platform admin lands in `/platform`, everybody else in their own shop, `/app`. An owner who types a `/platform` address is sent
  to their shop, and the server refuses every request behind it.
- **`/platform` looks at shops from outside:** which need help, sales of all shops, adding a shop, its owners, pausing it, its couriers, the couriers' money.
  It has no products, no orders and no till, and shows no shopper.
- **To work in a shop, an admin opens it.** A dark bar then names the shop on every page, with "Leave the shop". No shop is ever opened by itself.
- **The server writes down each visit** (one line per person, shop and half hour), and every pause, new owner and courier change. The app can't edit these lines.
- **Adding a shop** asks for its name and the owner's email. The owner gets a link, good for seven days, to choose a password. The shop starts on trial with one
  location, one warehouse, and the clothing categories, sizes and colours. Prices include VAT.
- **An account that never proved its email address can't be given a shop:** anyone could have registered with it first.
- **Paused** closes the shop to its owner and staff, and its website can take no order, at once. Nothing is deleted. A reason must be written.

## Consequences
- Every platform admin can do everything in every shop. Smaller roles for the platform's own staff do not exist yet.
- The visit says who and when, not what they changed.
- The website of a paused shop still shows the pages it had saved, without stock. A "closed for now" page does not exist yet.
- Plans and bills for the shops come next; "Trial" has no end date until then.

## Evidence
Backend: `apps/platform_admin/tests`. Admin app: `landing.test.tsx`, `TenantProvider.test.tsx`, `jobs.test.ts`. In a browser: `scripts/sandbox/platform.mjs`, `scripts/sandbox/money.mjs`.
