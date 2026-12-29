# The website, in the admin app

The backend side is `apps/storefront`; the site itself is
`clothing_website_frontend` in the other repository. Whatever an owner may
change about the website is data, saved with `PATCH /settings/website/`.

## Website (`/app/ecommerce/website`)

`WebsiteSettingsPage` holds one draft for six tabs in
`features/ecommerce/website/`: Look (home page, colors, first piece, with a
phone preview that shows a real photo and price), Shops and hours,
Delivery, Payment, Contact and returns, Products.

- Only the sections that changed are sent (`changesOf`), so an empty box in
  one tab never blocks saving another. `SaveBar` comes up when something
  changed.
- A mistake found by the server opens the tab it is in (`tabOfError`).
- What still keeps shoppers out comes from the server (`problems`) as a
  list; pressing a line opens the place where it is put right.
- The ready-made colors in `colours.ts` are tested against the contrast the
  website asks for (text 7:1, button 3:1); the server checks the same.
- Products lists what is not shown, and why, in the server's words.

## Website orders (`/app/ecommerce/orders`)

Waiting for a call, to send, not paid yet, money to send back. Staff call,
confirm, and book the parcel with a courier from the same window
(`features/shipping/ShipmentPanel.tsx`).

## Stores (`/app/ecommerce/stores`)

`StoresPanel`: the website's address and its keys. A key is shown once.

## Checked by

`scripts/sandbox/admin.mjs` and `money.mjs` in the website repository, in a
real browser on the real backend.
