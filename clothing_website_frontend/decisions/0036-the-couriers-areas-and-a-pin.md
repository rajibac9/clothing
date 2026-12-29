# 0036: The shopper chooses one of the courier's areas, and can pin their door

- Status: Accepted. Amends [0033](0033-orders-on-the-site-and-one-backend.md) and [0034](0034-parcels-by-courier.md).
- Date: 2026-12-29
- Deciders: founder ("select the district and then the area… below the landmark a map where I can give my location"), engineering

## Context
Checkout asked for one of the shop's two zones, then a district and a free-text address. Staff had to work out which Pick & Drop branch covers it, the
fee was a guess, and Nepali addresses are hard to find from words alone. The founder's other shop already sells by Pick & Drop's own list.

## Decision
- **The place is one of Pick & Drop's areas.** The shopper types a few letters, or chooses the district and then the area, grouped by branch with its
  price. The order keeps the branch and the area; the server works out the district and the province from the branch.
- **The list** is Pick & Drop's export of 2026-12-28: 590 branches, 4,956 areas. It ships with the backend, and is replaced by the courier's live
  list where the key is set. The live list has no prices, so those stay the export's until a platform admin changes them (Django admin, Courier branches).
- **The shop's delivery areas are made of districts**, and the one that names none is the rest of Nepal. With "Follow Pick & Drop's price" on, the shopper
  pays the shop's fee, or the courier's price for their area where that is higher.
- **The bag no longer asks for an area.** The checkout asks once.
- **Then the street or tole, the city, the ward, the landmark, and a map.** The pin stays in the middle and the map moves under it: by finger, mouse, keys
  or "Use my location". The pin is optional, and goes when the area changes.
- **The pin goes with the order:** staff open it from the order, Pick & Drop gets it as `customerLatitude` and `customerLongitude`, and a map link starts
  the note for the rider, so any courier can use it.
- **The map is drawn here, with no map library** (`src/lib/slippy.js`, `src/features/checkout/PinMap.jsx`): one pin and a few pictures did not need a package.

## Consequences
- **OpenStreetMap's free server may refuse a busy shop.** Its rules ask for the credit on the map, no robots, and promise nothing. `MAP_TILES_URL` and
  `MAP_CREDIT` switch to a paid server without a code change. If the map does not load, the order still goes through.
- **Tests never ask that server for anything:** they answer for it themselves.
- **Privacy:** the shopper's browser asks OpenStreetMap for pictures only once an area is chosen, so it learns their IP address and roughly where they look. The
  exact spot is sent to the shop, never shown on the order page, and passed to the courier only when a parcel is booked.
- "Use my location" works on `https://` and on localhost only: that is the browsers' rule.
- A district with no branch (today Rukum East) can't be chosen.
- Areas and places are matched to the map by name, so the map opens on the area for 914 of them, else on the branch or the district.

## To be verified
That Pick & Drop's riders really see the coordinates. Their API accepts them; no real parcel was booked to look.

## Evidence
`tests/e2e/buy.spec.js`, `tests/unit/area-and-map.test.js`, `scripts/sandbox/checkout.mjs`, `scripts/sandbox/admin.mjs`, and in the backend
`apps/storefront/tests/test_delivery.py` and `apps/shipping/tests/test_shipping.py`. The list is rebuilt with `scripts/places/build-areas.mjs`.
