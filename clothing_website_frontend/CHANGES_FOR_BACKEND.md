# Changes for the backend: photos of garments, shoes and bags

One standard for every product photo, so that any garment turns round and any shoe stands on the site without anyone touching code. This file
says **what must be kept**, **what to add**, and what is done. 
**Done 2026-12-28:** 1, 2, 4, 6 and 7 (admin app: a product's Lookbook Photos and Website tabs). Of 3, each photo has its choice once uploaded;
front and back side by side, and "no back yet", are still to do. So is 5, cutting out on upload.

Everything else the backend needs is in [BACKEND_UPGRADE.md](BACKEND_UPGRADE.md).

Checked against the backend's code on 2026-12-28.

## The standard

Every product has up to six kinds of photo. The kind decides where the shopper sees it.

| Kind | Needed? | Where the shopper sees it | Caption today (`alt_text`) | `role` once change 1 is in |
|---|---|---|---|---|
| **Front**, cut out | Yes, to hang on the rail | On the hanger | `cutout: Red jacket` | `front` |
| **Back**, cut out | Wanted | On the hanger, with **Front \| Back** | `cutout-back: Red jacket` | `back` |
| **Close-up** | Optional | Below the buy buttons | `detail: Collar` | `detail` |
| **Ordinary photo** | Optional | Link previews; the piece itself only if there is no cut-out | anything else | `photo` |
| **Worn**, cut out | Optional | In the line of people the home opens with; on the product's page if it has no other photo | `worn: Red jacket` | `worn` (not yet in the backend, change 8) |
| **Shadow** | Optional: the site makes one | On the wall behind the garment | `cutout-shadow:` | `shadow` |

A front and a back must match, or the garment jumps when it turns:

- the same garment, hanger and distance; one front and one back for each product;
- 1200 × 1500 px WebP with a transparent background;
- the point where the hook meets the bar at x 600, y 90;
- real photos only. A back is never mirrored, drawn or generated. No back photo means no switch, and nothing breaks.

### Shoes, bags, hats and belts

Bags, hats and belts stand on a turning table ([ADR 0030](decisions/0030-what-cannot-hang-stands.md)); shoes ride a big wheel
([ADR 0031](decisions/0031-shoes-on-the-big-wheel.md)). Each needs **one** cut-out, with the same
caption (`cutout: Tan boots`) and the same `role` (`front`):

- 1200 × 1200 px WebP with a transparent background;
- the thing centred, its lowest point at y 1104 (92% down);
- a shoe from the side, **toe to the left**, one shoe rather than the pair;
- no back: the site shows one side, and the other side goes in as a close-up.

The site tells them apart by the product's name, then its category, so nothing new is stored. The categories **Footwear** and
**Fashion Accessories** the backend already creates for each shop are the right ones: keep their names.

`npm run photos` makes every file to this standard, with their captions ([PHOTO_GUIDE.md](docs/PHOTO_GUIDE.md)).

## Keep: the site depends on these

Changing any of these breaks photos on the live site. Tell the frontend first.

- [x] `GET /api/v1/products/` and `/products/{id}/` return `images[]`, each with `image_url`, `alt_text`, `sort_order` and `is_primary`.
- [x] `alt_text` comes back exactly as typed, at least 255 characters. The caption prefixes above are read from it.
- [x] Uploaded files are public and served under `/media/…`.
- [x] WebP uploads are accepted and **stored untouched**. Turning them into JPEG would put a black box round the garment.
- [x] At least 5 MB a file (`MAX_PRODUCT_IMAGE_SIZE_MB`).
- [x] Products return `category_id`, `GET /api/v1/categories/` returns each category's name, and new shops start with *Footwear* and *Fashion Accessories*.
- [x] One product can hold several images, and `is_primary` may be any of them. The site picks front and back by kind, not by order.

## Add: in this order

Nothing here blocks the site. Front and back work today with captions; these make it safe for staff to do by hand.

### 1. A `role` on each product image

- [x] Backend

Today the kind is a word typed into the caption, so one typing mistake hides a back.

- `ProductImage.role`: a choice of `photo` (default), `front`, `back`, `detail`, `shadow`.
- At most one `front`, one `back` and one `shadow` for each product (unique constraints, like `unique_primary_image_per_product`).
- Accept `role` in `POST …/images/` and `POST …/images/upload/`, and return it in `ProductImageSerializer`.
- Migration: set `role` from existing captions, and leave `alt_text` as it is.

**The site already reads `role`** and falls back to the caption, so the two can go live in any order.

### 2. Correct a photo without deleting it

- [x] Backend

There is no way to edit an image: a wrong caption means deleting the photo and uploading it again.

- `PATCH /api/v1/products/{id}/images/{image_id}/` for `role`, `alt_text` and `sort_order`, with `products.media.manage`.

### 3. A Front / Back / Close-up choice in the admin app

- [ ] `clothing_admin_frontend`, `ProductImagesManager.tsx`

Files added together all get the same caption, so a front and a back uploaded at once become two fronts, and the back never shows.

- A Front, Back, Close-up or Photo choice beside **each** file. Until change 1 is in, write the caption prefix for the staff member.
- Show the front and the back side by side, and say when a product has no back yet.

### 4. Refresh the site when photos change

- [x] Backend

Part of the webhook in [BACKEND_UPGRADE.md](BACKEND_UPGRADE.md) 1.2: also call it when a product image is added, edited or removed. Until
then a new photo shows once the site refreshes its own copy.

### 5. Cut the garment out on upload

- [ ] Backend, optional

A worker that turns a phone photo into the files in the standard. [own.py](scripts/photos/own.py) is a working version to
copy. A person must approve each result: the automatic cut sometimes keeps a hand or a stand.

### 6. The kind of a product, chosen by staff

- [x] Backend, optional

A name can mislead: a "Slipper-print shirt" is a shirt. The site already obeys `Product.metadata.storefront.kind` when it is set
(for example `footwear`, `bag`, `accessory`, `shirt`, `jacket`; the full list is `SHAPES` in `src/lib/garment-kind.js`). A field for it in the
admin's product form would let staff correct a piece without renaming it.

### 7. Front and back in the new storefront API

- [x] Backend, with [BACKEND_UPGRADE.md](BACKEND_UPGRADE.md) 1.1

Send them ready sorted, so the site no longer works them out:

```json
"cutout": { "url": "/media/…/front.webp", "back": "/media/…/back.webp", "shadow": null, "alt": "Red jacket", "w": 1200, "h": 1500 }
```

`back` is `null` when there is no photo of it.

### 8. People in the clothes

- [ ] Backend and admin app

The home opens with a line of people wearing the shop's clothes ([ADR 0042](decisions/0042-people-in-the-clothes-open-the-home.md)) as soon as **five**
products have such a photo; until then it opens on the closet. To allow it:

- a new role `worn` for a product image, chosen in the admin's Website tab like Front and Back;
- in the storefront API, on both the list and the product: `"worn": { "url": "/media/…/worn.webp", "alt": "Red jacket", "w": 960, "h": 1240 }`, or `null`.
  The photo is also sent in `images`, as an ordinary one.

The file: one person, whole, from hair to shoes; 960 × 1240 px WebP with a transparent background; standing on the line y 1216; 1180 px tall.
A real photo of a real person who has agreed to it, in the shop's real garment. `scripts/samples/worn.py` makes files to this standard.

### 9. The shop's logo mark

- [ ] Backend and admin app

The site shows a shop's mark beside its name, in the browser's tab and in the footer ([ADR 0043](decisions/0043-a-logo-and-an-address-for-everything.md)).
It reads `Tenant.settings.fashion_space.brand.mark`: **one SVG path** (the `d` of a single `<path>`, even-odd fill) on a 64 × 64 board, at most 4000 characters,
nothing but path letters and numbers. It is drawn in the text's own colour, so it must work in one colour. Anything else, or nothing, and the shop's name stands alone.
In the storefront API: `"brand": { "name": "…", "mark": "M23 13.5A9…" }`, or `null`.

In the admin: a field for it in the shop's website settings. An upload that reads the path out of an SVG file is nicer than a text box.

## Not covered yet

- **A front and back for each colour.** The site shows one pair for each product, whichever colour is chosen. The backend can
  already store photos for a variant (`ProductVariantImage`); if a shop needs this, the standard above applies to those too.

## How to check a change

`npm run sandbox`, then `npm run test:sandbox`: it runs the site against a throwaway copy of this backend and checks that
every front and back comes through.
