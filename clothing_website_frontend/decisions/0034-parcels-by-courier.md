# 0034: Parcels go by Pick & Drop and Nepal Can Move, from the order itself

- Status: Accepted. Fills in answer 9 of [0033](0033-orders-on-the-site-and-one-backend.md).
- Date: 2026-12-28
- Deciders: founder ("for now used pick and drop, we will use Nepal Can Move also"), engineering

## Context
Staff copied each confirmed order into the courier's website by hand. The founder has a Pick & Drop key, and notes from an earlier system that used
it. Those notes list what went wrong there: parcels booked twice, orders marked sent without a courier number, statuses never read back.

## Decision
One backend app, `apps/shipping`, with one small driver per courier (`apps/shipping/couriers/`). Everything else is shared.

- **Never booked twice.** The order is claimed in the database, and saved, before the courier is asked; one live parcel per order is a database rule.
- **"No" and "no idea" are different.** A clear refusal frees the order. A lost answer makes the parcel *Needs a check*: nothing sends it again until
  a person has looked at the courier's website.
- **The cash to collect is worked out by the server**, never typed.
- **Staff choose the branch.** We suggest from the district, area and landmark, and fill it in only when one branch clearly fits.
- **"The rider has it"** takes the stock out and emails the shopper the tracking link. If nobody presses it, the courier's status does.
- **We ask for statuses** (a few parcels a round, each every 30 minutes). Nepal Can Move can call us instead, but does not sign its calls. A status we don't
  know is shown as written and changes nothing.
- **An order a courier has can't be cancelled here first.** Neither API offers cancelling that we know of, so staff cancel with the courier, then record it.
- **One courier account for the whole platform**, so the cash for every shop is paid into it. Only a platform admin can switch a courier on for a shop.
- **Nothing real happens by accident.** Booking and pickups need `COURIERS_LIVE=True`, for the live server only. Tests and the sandbox use a courier on
  the same computer (`apps/shipping/tests/fake_courier.py`), whatever keys are in `.env`.

## Changed on 2026-12-29, with Pick & Drop's own API pages
- **Cancelling a Pick & Drop parcel cancels it with them.** If they refuse, it stays booked here. Nepal Can Move stays as decided above.
- **A lost answer can be looked up** by our reference. Finding it settles the parcel; not finding it proves nothing, so it still waits for a person.
- **The pickup address is one of theirs.** Only a platform admin sees that list and chooses, because it holds every shop's address, and no parcel can be
  booked before one is chosen: with one shared account, the rider could go to another shop.
- Their pages for webhooks and for the delivery price have not been read yet, and no page lists their status words.

## Consequences
- The platform must pay each shop the cash collected for it. Nothing here does that sum yet.
- The tracking link opens the courier's own page. What that page shows to whoever has the link is theirs to decide; we have not seen one.
- A parcel that comes back needs a return recorded by hand, so the stock is right.
- Usual fees are copied from the earlier system and may be out of date. The real charge comes back with the booking.

## Evidence
- On Pick & Drop's live server, reading only: 614 branches, 610 of them usable. Order lookups answer "Vendor not found for the current user", so
  **booking will probably fail until Pick & Drop links the key to a vendor account.**
- Backend tests: 26 new, among them four people pressing Book at once and two people changing the settings at once. Browser: `scripts/sandbox/admin.mjs`.
- **Not verified:** a real booking, status or pickup with either courier. Nepal Can Move follows an open-source SDK and has never met their server: it needs a token.
