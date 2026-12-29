# Backend upgrade list

Everything the storefront needs from `../clothing/backend` (Django) that the
backend does not do today. Garment photos (front, back, close-ups) have their own file:
[CHANGES_FOR_BACKEND.md](CHANGES_FOR_BACKEND.md).

> **2026-12-28 ([ADR 0033](decisions/0033-orders-on-the-site-and-one-backend.md)):** we now change the backend ourselves.
> **Done:** 1.1, 1.2, 1.3, 1.4 (by email, not SMS), 1.5, 1.6, 1.7, 1.10, 3.1; 2.1 with a worker process instead of Celery.
> **Partly:** 1.9 (the shopper's order page is there; invoice PDF and return requests are not) and 2.2 (still JSON only: shop-front photo, secrets,
> size chart, swatch colour, light side).
> **Couriers** ([ADR 0034](decisions/0034-parcels-by-courier.md)): built; waiting for Pick & Drop to link the key to a vendor account, and for a Nepal Can Move token.
> **Money** (ADRs [0037](decisions/0037-the-riders-cash.md), [0038](decisions/0038-pay-by-qr-and-the-delivery-fee-first.md), [0039](decisions/0039-orders-from-a-chat.md)): built. The couriers' cash
> matched to orders, Fonepay QR and the delivery fee first (1.8; waiting for a merchant account and its document), chat orders, a source on every order.
> **Still to do, in order:** cloud photo storage (0.4, 2.3), a real server with email,
> eSewa (1.8), SMS codes. **Not now:** P3, a database per shop. The text below is the original request, kept for its reasons.
 The frontend keeps building against
fixture data and the `erp` driver in the meantime (ADR 0012).

Audited against the backend source on 2026-12-20, and run against the real
backend on 2026-12-27 ([ADR 0025](decisions/0025-working-on-the-real-backend.md)). Details and file references
are in [docs/BACKEND_INTEGRATION.md](docs/BACKEND_INTEGRATION.md). Each item
says what the frontend does until it lands, so nothing here blocks frontend
work.

Priority: **P0** needed for the first real store (read-only, WhatsApp
orders) · **P1** needed for on-site checkout · **P2** scale and polish.

---

## P0: first real store on the `erp` driver (no backend code needed)

These are data and config tasks only. No migrations.

### 0.1 Read-only service account per tenant

- Create a custom role (no system role fits) with `POST /api/v1/roles/` and
  exactly these permission codes:
  `products.product.view`, `products.category.view`, `branches.branch.view`,
  `warehouses.warehouse.view`, `business.business.view`, `settings.setting.view`.
- **Never** grant `products.product_cost.view`.
- Create user `storefront-bot@<brand>`, add a membership on the tenant, assign the role.
- Hand over (server env only, never in git): `ERP_SERVICE_EMAIL`,
  `ERP_SERVICE_PASSWORD`, `ERP_TENANT_ID` (Tenant **public_id UUID**), the
  store domain(s) for `STORE_HOSTS`, and `MEDIA_ORIGIN`.
- Check: the login throttle (10/min per IP) is fine; the driver logs in about 4 times an hour.

### 0.2 Seed `Tenant.settings["fashion_space"]`

The frontend validates this with `validateWorld()` and refuses to render a
store whose block is invalid, with readable errors in the server log. Run
`node scripts/check-worlds.mjs <file.json>` in this repo against the JSON
before saving it.

```jsonc
{
  "archetype": "streetwear",                 // streetwear | formal | minimal | traditional | bridal | womenswear
  "tokens": { "ground": "#e4e2dd", "ink": "#111111", "stone": "#6b6762", "earth": "#8a3b1e" }, // exactly four, ink/ground ≥ 7:1
  "story": "b-shutter",                      // b-shutter | a-gallery | c-rack: the home story (ADR 0020, 0023). Admin: offer both; a-gallery stores need a
                                             // gallery bake on the frontend after a colour change (until then bays show stacked)
  "scene": { "dressing": "concrete" },       // concrete | textile (optional, defaults by archetype)
  "since": { "ad": 2019, "bs": 2076 },       // optional; never invented
  "cover_line": null,                        // optional owner sentence
  "colophon": null,                          // optional, one line ≤ 80 chars, e.g. "Woven in Tehrathum, sewn in Kathmandu." (BIBLE §10 footer)
  "brand": { "name_ne": "कालो धागो" },       // optional
  "contact": { "whatsapp": "+977 98XXXXXXXX", "viber": null, "order_channel": "whatsapp" },
  "locations": {                             // keyed by Branch.code; only branches listed in "hours" become shops
    "JHM": { "frontage": "shutter", "landmark": "Opposite the bakery", "shop_front_photo": null, "phone": "+977 1-5XXXXXX" }
  },
  "hours": {                                 // Asia/Kathmandu, [] = closed, no overnight spans
    "JHM": { "sun": [["10:00","19:30"]], "mon": [["10:00","19:30"]], "tue": [["10:00","19:30"]],
             "wed": [["10:00","19:30"]], "thu": [["10:00","19:30"]], "fri": [["10:00","19:30"]], "sat": [] }
  },
  "closures": {                              // optional, M3: whole-day festival closures, Kathmandu dates, ≤ 10 per shop
    "JHM": [ { "date": "2027-10-11", "label": "Dashain" } ]
  },
  "delivery": {
    "zones": [
      { "code": "valley",  "label": "Kathmandu Valley", "label_ne": "काठमाडौं उपत्यका", "fee": "100.00", "eta": "1–2 days", "cod": true, "districts": ["Kathmandu", "Lalitpur", "Bhaktapur"], "by_area": true },
      { "code": "outside", "label": "Outside the Valley", "label_ne": "उपत्यका बाहिर",   "fee": "200.00", "eta": "3–5 days", "cod": false, "districts": [], "by_area": true }  // no districts: the rest of Nepal; by_area: ADR 0036
    ]
  },
  "policy": { "return_days": 7, "complaints_phone": "+977 98XXXXXXXX" },
  "legal": { "docscp_no": null },
  "rooms": { "atelier": { "enabled": false } },
  "secrets": { "enabled": false },
  "commerce": { "warehouse_id": null }       // e-commerce Warehouse public_id; null = default non-transit warehouse
}
```

### 0.3 Seed products

For each product to show (start with 3 to 5):

- `status = "active"`, `tax_inclusive = true` (see 1.6), a unique `slug`.
- **At least one size (variant).** A product with no variants can't be ordered, so it is hidden.
- `metadata.storefront`:
  ```jsonc
  { "published": true, "approved": true,            // literal true only
    "kind": "tee",                                   // optional: tee polo shirt knit hoodie jacket trucker biker puffer blazer coat
                                                     // trousers shorts dress jumpsuit skirt kurta drape;
                                                     // footwear bag accessory stand on a table or the shoe wheel (ADR 0030, 0031);
                                                     // else read from the name, then the category
    "name_ne": "बक्सी टी",
    "plinth_note": "240 gsm, dropped shoulder.",     // ≤ 600 chars each
    "care_note": "Cold wash inside out.",
    "fabric": { "composition": "100% cotton", "gsm": 240, "origin": "Knitted in Birgunj" },
    "fit": { "profile": "boxy", "model_note": "Model is 178 cm and wears M.",
             "size_tip_out": "The M is gone. The L runs a thumb larger; we'd take it.",
             "chart": { "unit": "cm", "rows": [{ "size": "S", "chest": 104, "length": 66 }] } },
    "media": { "cutout_url": null, "cutout_shadow_url": null, "light_side": "left", "hook_tip_y": 0.04 },
    "seo": { "title": null, "description": null, "keywords_ne": [] },
    "allow_preorder": false }
  ```
- `ProductVariant.metadata.storefront.color_hex` = the real dye colour (`#rrggbb`).
- Images: upload the phone photo; tag the background-removed one with
  `alt_text` starting `cutout:`, the same garment from behind with
  `cutout-back:`, and detail stills with `detail:`. `npm run photos` makes the
  files and their captions ([docs/PHOTO_GUIDE.md](docs/PHOTO_GUIDE.md)). One cut-out is
  enough: the site makes the smaller sizes and the soft wall shadow itself.
- Description, and attributes with codes `fabric` and `fit`, are shown when the
  matching `metadata.storefront` field is empty.
- Use Size and Color attributes with codes `size` and `color`.

### 0.4 Media must be reachable in production

`/media/...` is served from local disk and not served by Django in
production. Put it behind nginx (or object storage, see 2.3) at
`MEDIA_ORIGIN`. Only the site's server has to reach it: shoppers get the
photos from the shop's own address (`/media/…`).

---

## P1: backend code changes (the `storefront` driver and checkout)

Until these exist: the frontend runs the `erp` driver (one tenant per
deployment), orders go through WhatsApp per piece and for the whole bag,
and checkout UI is not rendered.

### 1.1 `apps/storefront`: public read API (biggest unlock)

- Resolve **host → `Store` → tenant** (`Store.domain` exists but nothing reads it).
- Authenticate with `StoreAPICredential`: `Authorization: StoreKey <key_id>:<secret>`
  plus `X-Store-Domain`, constant-time compare against `secret_hash`. Today
  the model exists and nothing authenticates with it.
- Endpoints, public-safe serializers only (no cost, on-hand, reserved,
  reorder levels, warehouse names; `available` capped at 10; prices
  tax-inclusive decimal strings with 2 places):
  `world/`, `collections/`, `collections/<slug>/`, `pieces/<slug>/`,
  `stock/?piece=<slug>`, `search-index/`.
- The response shapes should match `src/lib/contracts.js` in this repo
  (`PieceDTO`, `CollectionDTO`, `StockDTO`); then the frontend switch is an
  env change (`BACKEND_MODE=storefront`).

Also fixes the `erp` driver's workarounds:
| Today | Needed |
|---|---|
| No slug lookup; the driver lists every product to find one | Lookup by slug |
| Matrix sums all warehouses unless `?warehouse=` is passed | Storefront stock always from the e-commerce warehouse |
| `is_out_of_stock` means `on_hand <= 0`, ignoring reservations | Status from `available_quantity` |
| `is_low_stock` is true at 0 available with reorder level 0 | Status from `available_quantity` |
| Single objects use `{success, data}` but paginated lists come raw | One envelope rule |
| Prices come with 4 decimal places | 2 places for NPR |

### 1.2 Revalidation webhook

**The frontend side is built and works in `erp` mode.** After commit, on save of
Product, ProductVariant, ProductImage, Category, Branch, `EcommerceSettings`,
`TaxSettings`, `BusinessSettings` and `Tenant.settings`, send:

```
POST https://<store domain>/api/revalidate
X-Timestamp: <unix seconds>                       within 5 minutes of now
X-Signature: sha256=<hex HMAC-SHA256 of "<timestamp>.<raw body>" with REVALIDATE_SECRET>

{ "tags": ["piece:boxy-tee", "collections"] }     1 to 100 of: world | collections | collection:<slug> | piece:<slug> | all
```

| Changed | Tags |
|---|---|
| A product, its sizes, prices or photos | `piece:<slug>`, `collection:<slug>`, `collections` |
| A category | `collection:<slug>`, `collections` |
| Settings, branch, tax, brand | `world` |
| Import, or unsure | `all` |

No host in the tags: the address decides the store. `REVALIDATE_SECRET` is at
least 16 characters, the same on both sides. 200 means done, 401 means the
signature or clock is wrong. Retry 5xx. Stock changes don't need a call; stock is
always read live. Until this exists, pages refresh every 300 s.

### 1.3 VAT-safe checkout quote

`checkout/quote/`: server totals for a bag (lines, delivery fee by zone,
discounts). Today `apps/sales/services/calculations.py` always **adds** tax
on top of the line price. For tax-inclusive prices the VAT must be
extracted, not added (`vat_amount_additive = 0`, backend spec §9.2). Never
charge VAT twice.

### 1.4 Shopper phone + OTP

`otp/send/`, `otp/verify/` with a `CustomerOTPChallenge` model: rate limits
per phone and per IP, short expiry, phone stored as **HMAC-SHA256 with a
secret pepper** (not salted plain SHA-256 as the blueprint says).

### 1.5 Place order

`checkout/place/` built on `create_sales_order` / `confirm_sales_order`,
plus what they lack: an **idempotency key**, an order **source/channel**
field (`web`, `whatsapp`), a payment method, a stock reservation with
expiry, and the delivery address in Nepal's format (province, district,
municipality, ward, tole, landmark).

Until then the site's WhatsApp message carries the SKU, area, fee and a
reference (`W-7K3QD`) that staff put in `customer_reference`
([BACKEND_INTEGRATION §3.8](docs/BACKEND_INTEGRATION.md)). Keep that field
searchable. The same reference can become the idempotency key here.

### 1.6 Tax-inclusive default

`Product.tax_inclusive` defaults to `false`. With tax enabled, the
frontend hides such products (it never adds 13% itself) and lists them in
the dev health report. Decide one rule: either default new products to
`true` when `TaxSettings.prices_include_tax` is on, or make that setting
authoritative.

### 1.7 Not VAT-registered shops

When `TaxSettings.tax_enabled = false`, "INCL. VAT" is not true, so the
frontend shows the bare price with no tax words (Q13). It reads the flag from today's settings
API; the new world API (1.1) must keep exposing `tax_enabled`.

### 1.8 Payments

Real adapters with verified webhooks: COD first, then Fonepay QR, eSewa,
Khalti. Today there is only a mock provider and the webhook always rejects.

### 1.9 Orders after placement

`orders/<number>/` (tracking, by order number + phone OTP), invoice PDF
(electronic invoice notice is shown on the site), returns request
(7-day policy).

---

### 1.10 Stock for several products in one call (optional, speed)

A list page needs live stock for up to 12 products, which is 12 `matrix/`
calls today. `stock/?piece=a,b,c` in 1.1 would make it one.

---

## P2: infrastructure and owner tools

### 2.1 Cache and task runner
Redis and a task runner (Celery or similar) for stock reservation expiry,
OTP rate limits and webhook retries. Neither is installed.

### 2.2 Owner editors in `clothing_admin_frontend`
Every ❌ row in BACKEND_INTEGRATION.md §6: colours (with a live contrast
check), archetype and dressing, hours per branch, frontage, landmark,
shop-front photo, delivery zones, return days, order channel, WhatsApp and
Viber numbers, `since`, cover line, festival dates, secrets on/off, per
product fabric/fit/care/size chart/notes, swatch hex per variant,
publish/approve, cut-out tag and light side. Until they exist, stores are
set up by seeding JSON (0.2, 0.3).

### 2.3 Media pipeline
Object storage + CDN, and a background-removal step for cut-outs (open
question Q6). Today: local disk. Smaller AVIF/WebP sizes are made by the site,
so they are no longer needed from the backend.

### 2.4 Known spec bugs to carry correctly
- Courier cutoff: `in_valley and (hour < 10 or (hour == 10 and minute <= 30))` (the blueprint's version has an operator-precedence bug).
- Phone hashes: HMAC-SHA256 with a pepper (1.4).
- Multi-tenancy stays shared-DB row-level (`TenantOwnedModel`); no DB per tenant.

---

## P3: one database per shop (ADR 0017)

**Status: proposed design, not accepted.** Until
[ADR 0017](decisions/0017-database-per-shop.md) is accepted, the last bullet of
2.4 (shared-DB row-level tenancy) stays in force. Every item below links to
the ADR section that specifies it. The frontend changes nothing for any of
them: the `erp` driver keeps sending `X-Tenant-ID`, the `storefront` driver
keeps sending `X-Store-Domain` + `StoreKey`.

Order: 3.1 to 3.6 can land on the shared DB first, with only the control
alias, and change no behaviour. 3.7 onward needs PgBouncer and the first
shop database.

### 3.1 Fix the cross-tenant existence oracle (do now, independent of the ADR)
`apps/settings/views.py` (~172) looks up `default_payment_method_id` without a
tenant scope, so another tenant's id gets 400 where an unknown id gets 404.
Scope the lookup to `tenant=None` or `request.tenant`.
[ADR 0017, Finding 7](decisions/0017-database-per-shop.md#findings-that-matter-for-this-design-and-some-that-matter-today)

### 3.2 `common/db/`: shop context, router, transaction helpers
`contextvars`-based `current_shop`, `activate_shop()`, `ShopRouter` (platform
models → control; everything else → active shop; fail closed with no shop;
raise on cross-shop instances), `shop_atomic()` / `control_atomic()` /
`shop_on_commit()`, and `ShopContextMiddleware` that resets the context in
`finally`. Set `DATABASES["default"] = {}` and add `control`.
[ADR 0017 D1, D3](decisions/0017-database-per-shop.md#d3-routing-from-request-to-connection)

### 3.3 Transaction codemod
Rewrite all 323 `transaction.atomic` uses (83 files) and the 2 `on_commit`
calls to the helpers from 3.2; add a lint rule banning bare
`transaction.atomic` under `apps/`. With `default = {}`, a missed call fails
the test suite.
[ADR 0017 D3 step 6](decisions/0017-database-per-shop.md#d3-routing-from-request-to-connection)

### 3.4 Control-plane models and shop activation
New `ShopDatabase` and `ShopDomain` in `apps/tenants/models/`.
`HasTenantContext` calls `activate_shop()` after `resolve_tenant_context()`;
`TenantMemberListView` and `MembershipRoleAssignmentView` activate
explicitly; `TenantViewSet.create` runs provisioning.
[ADR 0017 D2, D3](decisions/0017-database-per-shop.md#d2-what-lives-where-and-where-global-identity-lives)

### 3.5 Mirror sync for User, Tenant, TenantMembership
Write-through from `apps/tenants/services.py` and `apps/accounts/services.py`
(control first, then idempotent upsert into each affected shop DB; never copy
password hashes) and a `reconcile_shop_mirrors` command.
[ADR 0017 D2](decisions/0017-database-per-shop.md#d2-what-lives-where-and-where-global-identity-lives)

### 3.6 Per-shop loops in signals and cron commands
`apps/notifications/signals.py` (374, 395), `apps/documents/tasks.py` (77),
and the 7 cron commands listed in the ADR run once per live shop with that
shop activated and errors isolated per shop. Seed commands use fixed PKs for
system rows.
[ADR 0017 D8](decisions/0017-database-per-shop.md#d8-background-jobs)

### 3.7 PgBouncer and roles
PgBouncer in transaction mode with a fallback `*` database entry, small
per-shop pools and a global cap; shop aliases use `CONN_MAX_AGE=0` and
`DISABLE_SERVER_SIDE_CURSORS=True`; roles `erp_app` / `erp_migrator`; no
`dblink`/`postgres_fdw`; set the gunicorn worker count. Load-test at 50 and
200 shop databases before go-live.
[ADR 0017 D4](decisions/0017-database-per-shop.md#d4-connection-pooling-and-counts)

### 3.8 `shop_template`, `provision_shop`, `migrate_shops`
Template DB migrated and seeded; provisioning by `CREATE DATABASE ...
TEMPLATE`; registry file and worker reload; parallel per-shop migrations with
per-shop failure status; expand/contract migration rule; multi-DB isolation
test suite.
[ADR 0017 D5, D6](decisions/0017-database-per-shop.md#d5-migrations-across-n-databases)

### 3.9 Backups, restore, drills
Nightly `pg_dump -Fc` per database plus the shop's `tenant/<public_id>/`
files; cluster WAL archiving for PITR; `restore_shop` with mirror reconcile;
a monthly restore drill.
[ADR 0017 D7](decisions/0017-database-per-shop.md#d7-backups-and-restore-per-shop)

### 3.10 Move existing tenants out of the shared DB
The shared DB becomes control. Per tenant: read-only, clone template, copy
rows in FK order with PKs kept, remap `content_type_id`, `setval` sequences,
write mirrors (including former staff referenced by rows), verify counts and
checksums, go live; keep old rows 30 days.
[ADR 0017 D10](decisions/0017-database-per-shop.md#d10-data-migration-from-the-current-shared-database)

### 3.11 Platform metrics and shop move-out
`platform_metrics` fan-out into a control table; `move_shop_out` for the
"own instance" offer. Cross-shop analytics ETL only when a report needs it.
[ADR 0017 D9, D11](decisions/0017-database-per-shop.md#d9-cross-shop-reporting)

---

## What the frontend already does so these are drop-in

- One data contract (`src/lib/contracts.js`) and three drivers; switching is `BACKEND_MODE`.
- `erp` driver built and tested on the real backend (`npm run sandbox`, `npm run test:sandbox`); needs only 0.1 to 0.4.
- `/api/storefront/stock` and `/api/bag/summary` already exist on our side as the BFF; they will forward to 1.1 and 1.3.
- `POST /api/revalidate` accepts 1.2's signature today.

## Garment kind and the Rack story (ADR 0023, 2026-12-27)

The home page can now be the Rack: one rail per kind of garment (jackets with jackets, hoodies with hoodies).

- `Tenant.settings.fashion_space.story` may be `"c-rack"` as well as `"b-shutter"` and `"a-gallery"`.
- **Garment kind: no backend change needed, only an editor.** The frontend reads `metadata.storefront.kind` (0.3), then the
  name, then the category. The owner needs a dropdown for it in the admin app.
- **Shoes, bags, hats and belts (ADR 0030, 0031)**: shoes ride a wheel, the rest stand on a turning table. Nothing new is stored: the name or the category decides.
- **Product photos:** what to keep and what to add is in [CHANGES_FOR_BACKEND.md](CHANGES_FOR_BACKEND.md). A
  product without a cut-out is only a link beside its rail (ADR 0024).
- Theme colours stay the four in `tokens`. Nothing new is stored.
