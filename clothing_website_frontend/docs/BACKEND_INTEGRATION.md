# Backend Integration

How this storefront gets its data from `../clothing/backend` (Django 5.2,
DRF 3.16). It covers what exists today, what is missing, and how we build
now without waiting and without throwaway code.

Audited against the backend source on 2026-12-20; the `erp` driver was run
against the real backend on 2026-12-27 (§3.7, ADR 0025). File references are
relative to `clothing/backend/`. Re-audit before each phase gate. The
backend changes too.

---

## 1. The honest starting point

The backend is a **staff ERP**. Every business endpoint requires a JWT for a
staff `User`, an `X-Tenant-ID` header, an active `TenantMembership` and an
RBAC permission. There is **no public, store-credential, or domain-resolved
API**. The `apps/storefront` described in
`../CLOTHING_BRAND_WEBSITE_BACKEND_MASTER_SPEC.md` Part 12 **does not exist yet**.

| Need | Exists today | Where / note |
|---|---|---|
| API root | ✅ `/api/v1/` | `config/api/v1/urls.py`, apps mounted flat (`/api/v1/products/`, …) |
| Response envelope | ✅ single objects `{success, message, data}`; **paginated lists come raw** `{count,next,previous,results}` (25/page, `page_size` ≤ 100); some arrays come bare | `common/mixins.py:39-51`, `common/pagination/pagination.py` |
| Tenant isolation | ✅ shared DB, row-level (`TenantOwnedModel`, `BusinessOwnedModel`) | `apps/tenants/models/base.py:163` |
| Tenant from host/domain | ❌ none; `Store.domain` is stored but never read | `apps/settings/models/ecommerce.py:40` |
| Store API key auth | ❌ `StoreAPICredential` model exists, **nothing authenticates with it** | `ecommerce.py:55-86` |
| Products / variants / categories | ✅ incl. `slug`, `tax_inclusive`, `metadata` JSON on Product and Variant | `apps/products/models/` |
| Lookup product by slug | ❌ detail is by `public_id`; list has no slug filter (`search` covers name/sku/barcode) | `views/product.py:62-117` |
| Size × colour matrix with stock | ✅ `get_product_variant_matrix()`, `GET products/{id}/matrix/` | `services/variant.py:771` |
| Live stock | ✅ `InventoryBalance.available_quantity` (on_hand − reserved) | `apps/inventory/models/balance.py:96` |
| Branches with lat/lng | ✅ | `apps/branches/models.py` |
| Branch opening hours | ❌ | → `Tenant.settings.fashion_space` (see §6) |
| Swatch hex on colour options | ❌ `AttributeOption` has no colour field | → `ProductVariant.metadata.storefront.color_hex` |
| Video / reel / turntable media | ❌ | → `Product.metadata.storefront.media` |
| Legal identity (name, PAN/VAT, reg no.) | ✅ `Tenant.legal_name`, `BusinessProfile.tax_number`, `.registration_number` | |
| Tax flags | ⚠️ `TaxSettings.tax_enabled / prices_include_tax / tax_display_mode` exist, **no rate, no VAT engine**; sales tax is always additive and caller-supplied | `apps/sales/services/calculations.py:33-66` |
| Order creation | ⚠️ `create_sales_order` / `confirm_sales_order` services exist; staff-only; no channel, source, idempotency or payment-method field | `apps/sales/services/sales_orders.py:109,194` |
| Shopper phone + OTP | ❌ | |
| Payments (eSewa / Khalti / Fonepay / COD) | ❌ mock adapter only; webhook always rejects | `apps/payments/providers/mock.py` |
| Promotion preview | ✅ `POST promotions/validate/` (staff RBAC); e-commerce channel "defined but unreachable" | `apps/promotions/services/preview.py:40` |
| Media | ⚠️ local disk only, root-relative `/media/<key>` URLs, one 300px thumbnail, no AVIF/WebP, not served by Django in production | `apps/documents/` |
| Celery / Redis / cache | ❌ none installed | `requirements/base.txt` |
| CORS | env-driven allow-list, credentials on | `config/settings/base.py:371` |

**Consequence:** read-only browsing can be powered by the real backend
**today** through a server-side bridge (§3). Checkout cannot, lawfully (the
`storefront` driver, §4, is the one that can). It
needs OTP, VAT-safe totals, idempotency and a public order endpoint. Until
those exist, order intent goes through WhatsApp (which is how these shops sell
today), and the bag hands its contents to WhatsApp as one message.

---

## 2. The seam: one contract, three drivers

Pages and components **never** know which backend they are talking to.

```
 Server Components / route handlers
            │   import { getWorld, getCollection, getPiece, getStock } from "@/lib/api-server"
            ▼
 src/lib/api-server.js        ← the only door. Picks a driver from BACKEND_MODE.
            │                    Returns contract DTOs (src/lib/contracts.js). Never raw backend JSON.
   ┌────────┼─────────────────────────┐
   ▼        ▼                         ▼
 fixtures   erp                       storefront
 (offline)  (today: staff ERP API     (target: /api/v1/storefront/*
            via read-only service      with StoreKey auth)
            account, server-only)
```

| `BACKEND_MODE` | Use | Reads | Writes (checkout) |
|---|---|---|---|
| `fixtures` | CI, visual regression, offline design work | JSON in `src/lib/backend/fixtures/` shaped exactly like the DTOs | A demo checkout: code 123456, no email, orders kept in memory ([ADR 0035](../decisions/0035-buy-on-the-site-first.md)) |
| `erp` | Development and pilot against the real backend now | Existing staff endpoints, mapped and redacted by `src/lib/backend/erp/` | **Disabled.** WhatsApp order only |
| `storefront` | Production target | `apps/storefront` contract (backend spec §12.2) | Quote, OTP, place, orders |

Rules:

1. **DTOs are the contract.** `src/lib/contracts.js` holds the JSDoc typedefs.
   A driver that cannot fill a field returns `null` for it. It never invents a value.
2. **Whitelist, never pass through.** Drivers build DTOs field by field. A new
   backend field never reaches the browser by accident.
3. **Money stays a decimal string** (`"4850.00"`) end to end. The client formats it
   with `npr()` and never does float arithmetic on totals. Totals always come from
   the server quote.
4. Switching driver is an env change. If a page needs an `if (mode === …)`,
   the contract is wrong. Fix the contract.

---

## 3. The `erp` driver (what we can use today)

### 3.1 Identity

- A dedicated staff user per tenant, e.g. `storefront-bot@<brand>`, with a **custom
  role** (no system role matches; create it with `POST /api/v1/roles/` and
  `permission_codes`, then assign it to the bot's membership). Exact codes,
  verified in `apps/roles/management/commands/seed_rbac.py` on 2026-12-20:
  `products.product.view` (list, detail, `variants` action and `matrix`),
  `products.category.view`, `branches.branch.view`, `warehouses.warehouse.view`,
  `business.business.view`, `settings.setting.view`. `tenants/current/` needs
  membership only. **Never** `products.product_cost.view`: without it the
  serializers *omit* `cost_price` / `effective_cost_price` (key absent, not null).
  The driver still whitelists, so a mis-granted role cannot leak cost.
- Credentials live in server env only: `ERP_SERVICE_EMAIL`, `ERP_SERVICE_PASSWORD`,
  `ERP_TENANT_ID` (Tenant `public_id`). Never `NEXT_PUBLIC_*`. Never sent to the browser.
- Token handling (built in `src/lib/backend/erp/http.js`): `POST auth/login/`
  returns `data.access` (15 min, no expiry field, so we read the JWT `exp`).
  The refresh cookie `erp_refresh_token` **rotates and blacklists on every use**,
  so the driver does not use it. It logs in again 60 s before expiry
  (≈ 4 logins/hour against a 10/min per-IP throttle), single-flight, and
  retries once after a 401.
- `X-Tenant-ID` must be the Tenant **public_id UUID** (slug or integer id → 404).
- One deployment equals one tenant in this mode. Multi-tenant by host arrives with the `storefront` driver.

### 3.2 Endpoint mapping

| DTO / function | ERP calls | Mapping notes |
|---|---|---|
| `getWorld()` | `tenants/current/`, `business/` (404 tolerated), `settings/business/`, `settings/ecommerce/`, `branches/?is_active=true` | `mapWorld()` merges `Tenant.settings.fashion_space` and validates with `validateWorld()`. Only branches with `fashion_space.hours[code]` become shops. Missing owner data (tokens, frontage…) is **not guessed**; the world fails validation with readable errors. If `EcommerceSettings.enabled` is false, render the quiet closed state (contact and visit info still shown). |
| `getCollections()` | `categories/?is_active=true` | Category tree, `sort_order`; a parent includes its sub-categories. Hero image from `Category.image`. |
| `getCollection(slug)` | `categories/` (slug→id), `products/?category=<id>&status=active` (all pages) | Apply the publish filter (§3.3). |
| `getPiece(slug)` | slug index (the list uses the same serializer as detail, so no detail call) → `products/{id}/matrix/?warehouse=<ecom>` + `products/{id}/variants/` (only for `metadata.storefront.color_hex`) | There is **no slug filter**; the index is the active product list, memoised 60 s in-process. Matrix is redacted (§3.4). |
| `getStock(slug)` | `products/{id}/matrix/?warehouse=<ecom>` (no-store) | Capped and redacted. `GET /api/storefront/stock?piece=` takes up to 12 slugs and answers `{ asOf, pieces: { <slug>: { variants } } }`. |
| `getSearchIndex()` | active product list | Built at revalidate time, ≤ 40 KB gz. |

The full-list-then-index approach is fine for boutique catalogues (tens to low
hundreds of styles). It is the main reason to build the `storefront` driver
before onboarding a large catalogue.

### 3.3 Publish filter (mirrors `EcommerceSettings`)

A product is shown when `status == "active"` **and**:

- `auto_publish_products` is true, **or**
- `metadata.storefront.published === true` and (`require_publish_approval` is false or `metadata.storefront.approved === true`).

### 3.4 Redaction and stock truth

- From the matrix keep only: variant `id`, `sku`, size/colour `option_code` + `option_value`,
  `effective_selling_price`, `effective_compare_at_price`, `is_effectively_active`, `available_quantity`.
  Never read `on_hand_quantity`, `reserved_quantity`, `reorder_level`, `warehouses[]`
  (which carries `warehouse_name`), `cost_price`, `effective_cost_price`.
- **Always pass `?warehouse=`.** Without it the matrix sums *every* balance, including
  inactive and transit warehouses.
- Ignore the backend's `is_out_of_stock` (it is `on_hand <= 0`, not available) and
  `is_low_stock` (true at 0 available with reorder level 0). Status comes from
  `available_quantity` via `contracts.stockOf()`.
- Decimals arrive with 4 places (`"2450.0000"`); `dec2()` normalises to 2 and rejects
  sub-paisa prices (the piece is hidden with a reason).
- `available` is capped at 10. `status` is `out_of_stock` (≤ 0), `low_stock` (≤ 3), else `in_stock`.
- No backorders unless `metadata.storefront.allow_preorder === true`.
- Use the e-commerce warehouse (`Tenant.settings.fashion_space.commerce.warehouse_id`,
  else the default active warehouse). Never `transit` warehouses.

### 3.5 Tax-inclusive or not shown

The law requires NPR prices to be tax-inclusive with an `INCL. VAT` label, and
the sales engine adds `tax_amount` on top of the line price. So:

- If `TaxSettings.tax_enabled` is true, a product is shown only when `Product.tax_inclusive === true`.
- Products that fail this are left out of the catalogue and listed in the dev-only
  catalogue health report (`/api/health/catalog`, disabled in production), so the owner can fix them.
  The frontend never adds 13% itself.
- If it is false (a shop without VAT), prices carry no tax words (`world.commerce.vat`, Q13).
- When `storefront` checkout exists, the backend applies the `vat_amount_additive = 0`
  rule for inclusive prices (backend spec §9.2). The frontend only displays the quote.

### 3.6 Media

- Backend image URLs are root-relative (`/media/…`) and stay that way: the site serves them on its own address and
  streams them from `MEDIA_ORIGIN` (`src/lib/media-proxy.js`, images and clips of this tenant only). URLs anywhere else are dropped.
- Phone sizes in AVIF/WebP come from Next's resizer (`src/ui/img.js`). Measure server CPU on the VPS before launch.
- **Cut-outs** (background-removed garments) are not made by the backend. A cut-out is a separately uploaded transparent
  PNG/WebP, referenced from `metadata.storefront.media.cutout_url` or tagged by `alt_text`: `cutout:`; also `detail:`
  `cutout-back:` (the same garment from behind: the piece page then turns it right round, [ADR 0028](../decisions/0028-own-photos-and-all-the-way-round.md))
  and, optionally, `cutout-shadow:`. `npm run photos` makes them with their captions ([PHOTO_GUIDE.md](PHOTO_GUIDE.md)). Any other `cutout-…:` image is ignored.
  See [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

### 3.7 When the ERP is slow, down or empty

| Situation | Shopper sees |
|---|---|
| Down | Every page already built, from its last good copy. The dock says live stock can't be checked; WhatsApp works; the bag opens |
| Slow | Pages from cache; each call gives up after its time limit and the last good answer is used |
| Down on a page never opened before | The store's own "try again" page |
| Ordering switched off (`EcommerceSettings.enabled`) | The whole shop, with "Ask the shop on WhatsApp" instead of the order buttons |
| No photo, no cut-out, no notes | The piece without that part, never a broken image |

Try it: `npm run sandbox` (needs PostgreSQL's binaries and the backend's virtualenv), then `npm run dev:sandbox` or
`npm run test:sandbox`. Stop the sandbox while the site runs to see an outage.

---

### 3.8 From a WhatsApp message to a sales order

With the `storefront` driver orders are placed on the website (§4). An order that comes by WhatsApp is entered by staff, today on Sales → Chat Order
([ADR 0039](../decisions/0039-orders-from-a-chat.md)). The message holds what the ERP's sales order form
asks for ([ADR 0027](../decisions/0027-bar-bag-visit-and-orders-the-erp-can-take.md)):

| In the message | In the ERP (Sales → New order) | Field |
|---|---|---|
| `Code KD-TEE-BLK-M` | Search the product by this code | `lines[].variant_id` |
| `2 × …` and the price | Quantity; the ERP fills in its own price | `lines[].quantity` |
| `Deliver to: Kathmandu Valley (NPR 100, …)` | Shipping amount | `shipping_amount` |
| `Name:`, `Address and landmark:`, and the chat's own number | Customer | `customer_id` |
| `Order reference: W-7K3QD` | Customer reference | `customer_reference` |

Before entering an order, search the order list for its reference: if it is there, the shopper sent the same bag twice.
A message for one piece, from a piece page, has the code but no area or reference.

---

## 4. The `storefront` driver (real shops)

Built 2026-12-28 ([ADR 0033](../decisions/0033-orders-on-the-site-and-one-backend.md)). Backend side: `clothing/backend/apps/storefront/`.

- **Key:** `Authorization: StoreKey <key_id>:<secret>` plus `X-Store-Domain: <host>`. In the admin app, Settings → E-commerce → API Keys → Generate shows
  the finished `STORE_CREDENTIALS_MAP` entry once: `{"shop.com.np":{"key":"<key_id>:<secret>","tenant":"<tenant id>"}}`. Many stores share one deployment.
- **Reads** (`/api/v1/storefront/`): `world`, `pieces`, `pieces/<slug>`, `collections`, `collections/<slug>`, `stock?piece=a,b`, `health`. One retry; if the
  backend is down, the last good answer keeps the pages open. Stock and checkout are always asked live.
- **Areas:** `delivery-areas` (cached): districts, their courier branches with the fee, and the areas under each. A quote takes the
  `branch`; an order's address takes `branch`, `area`, `municipality`, `ward`, `tole`, `landmark` and, if pinned, `latitude` and `longitude`.
  The server derives the district ([ADR 0036](../decisions/0036-the-couriers-areas-and-a-pin.md)).
- **Orders:** `checkout/quote`, `checkout/email/send`, `checkout/email/verify`, `checkout/place`, `orders/<id>`. The browser only talks to our own
  `/api/checkout/{quote,email,verify,place}`, which adds the key. An order is never sent again by itself.
- **Paying:** `cod` where the area takes cash at the door, otherwise `advance`: ordered on the site, paid to the shop after its call, and no parcel is
  booked before the payment is recorded ([ADR 0035](../decisions/0035-buy-on-the-site-first.md)).
- **Paying by QR:** where the shop has a Fonepay account and its owner switched it on, `fonepay` takes the place of `advance`, and `cod` may ask for the
  delivery fee first. Each way in a quote says `payNow` and `payLater`; the order sends the first back as `expected_pay_now`. Such an order is `unpaid`
  until its money arrives: `POST orders/<id>/pay/` gives a code to show, `GET` asks whether it was paid. The browser uses `/api/checkout/{pay,paid}`
  ([ADR 0038](../decisions/0038-pay-by-qr-and-the-delivery-fee-first.md)).
- **Refresh:** the backend queues a signed `POST /api/revalidate` with each change (§7); `python manage.py storefront_worker` sends it, sends the
  emails and gives back stock nobody confirmed. It must be running.
- **Owner side** (staff login, `X-Tenant-ID`): `GET/PATCH /settings/website/`, `/online-orders/` with `accept/` and `decline/`; `/shops/` for platform admins.

---

## 5. Contract DTOs (summary)

Full typedefs live in `src/lib/contracts.js`. Shapes:

```js
/** @typedef {{ code: string, label: string }} SizeOpt */
/** @typedef {{ code: string, name: string, hex: string|null }} ColourOpt  // hex = real dye colour */
/** @typedef {{ url: string, alt: string, w: number|null, h: number|null,
 *              role: "front"|"back"|"side"|"detail"|"cutout"|"other", caption?: string }} Img */

/** @typedef {{
 *   id: string, sku: string, size: string|null, colour: string|null,
 *   price: string, compareAt: string|null,
 *   status: "in_stock"|"low_stock"|"out_of_stock", available: number   // 0..10
 * }} VariantDTO */

/** @typedef {{
 *   id: string, slug: string, name: string, nameNe: string|null,
 *   collection: { slug: string, name: string } | null,
 *   price: string, compareAt: string|null, taxInclusive: true,
 *   images: Img[], cutout: Img|null, details: Img[],
 *   sizes: SizeOpt[], colours: ColourOpt[], variants: VariantDTO[],
 *   notes: { plinth: string|null, care: string|null,
 *            fabric: { composition: string|null, gsm: number|null, origin: string|null } | null,
 *            fit: { profile: string|null, modelNote: string|null, sizeTipOut: string|null,
 *                   chart: { unit: "cm"|"in", rows: Record<string, string|number>[] } | null } | null },
 *   media: { turntableUrl: string|null, reelHlsUrl: string|null, clipUrl: string|null },
 *   seo: { title: string|null, description: string|null, keywordsNe: string[] }
 * }} PieceDTO */

/** @typedef {{ asOf: string, variants: Record<string, { available: number, status: VariantDTO["status"], price: string }> }} StockDTO */
```

`WorldDTO` = the validated world config (look and rooms) plus `brand`, `legal`,
`contact`, `locations[]` (with `hours`), `tax`, `commerce` flags. Fields and
their sources are in §6.

---

## 6. Owner-editable data: where every field lives

"If a new store needs a code change, the architecture has failed." Every row
below is data the owner edits in the ERP admin (`../clothing/clothing_admin_frontend`).
**No parallel database.**

| Owner edits | Backend home | Admin UI today? |
|---|---|---|
| Brand name | `BusinessSettings.display_name` → `Tenant.name` | ✅ |
| Logo | `Tenant.logo` (URL field, not an upload) | ⚠️ URL only |
| Legal name, PAN/VAT, registration no. | `Tenant.legal_name`, `BusinessProfile.tax_number`, `.registration_number` | ✅ |
| DoCSCP e-commerce registration | `Tenant.settings.fashion_space.legal.docscp_no` | ❌ needs editor |
| Support email, phones, Instagram/Facebook | `BusinessSettings.*`, `Tenant.phone` | ✅ |
| WhatsApp / Viber numbers | `Tenant.settings.fashion_space.contact.{whatsapp,viber}` | ❌ needs editor |
| Four colours, archetype, rooms, home order, hero piece, threshold | `Tenant.settings.fashion_space.{tokens,archetype,rooms,home,hero_piece,scene}` | ❌ needs editor |
| Festival dates (BS label + AD dates) | `Tenant.settings.fashion_space.festivals[]` | ❌ needs editor |
| Secrets on/off | `Tenant.settings.fashion_space.secrets.enabled` | ❌ needs editor |
| Publish store | `EcommerceSettings.enabled` (+ `Store.is_active` later) | ✅ |
| Branch addresses, map pin | `Branch.*`, `latitude/longitude` | ✅ |
| Branch hours | `Tenant.settings.fashion_space.hours[<branch code>]` (weekly map, `Asia/Kathmandu`) | ❌ needs editor |
| Product name, price, compare-at, tax-inclusive, status | `Product.*` | ✅ |
| Phone photo per piece | `ProductImage` upload (`products/{id}/images/upload/`) | ✅ |
| Cut-out, detail stills, turntable, reel | `ProductImage` + `Product.metadata.storefront.media` | ⚠️ images yes, metadata editor no |
| On-model clip (≤ 5 s, silent, 2:3 MP4 ending on the first photo; Gallery, ADR 0019) | `Product.metadata.storefront.media.clip_url` (https:// or /media/) | ❌ needs editor (and video upload) |
| Fabric, fit, care, plinth note, size chart | `Product.metadata.storefront.{fabric,fit,care_note,plinth_note}` | ❌ needs editor |
| Real swatch colour per variant | `ProductVariant.metadata.storefront.color_hex` | ❌ needs editor |
| Publish / approve a piece | `Product.metadata.storefront.{published,approved}` | ❌ needs editor |

Added by the visual scenarios (V0), all under `Tenant.settings.fashion_space`
unless noted, and all needing editors:
- **Story and look:** `story`, `storyVariant`/`scene.dressing`, `shutterPaint`.
- **Copy:** `coverLine`, `footerLine`, `home.pick` (with a set-on date; it lapses after 7 days).
- **Shop facts:** `since`, `frontage` (street shutter / mall / upper floor / none), shop-front photo, `rooms.atelier.enabled`.
- **Delivery and returns:** `delivery.zones[]` (COD scope, fee, days), return days.
- **Ordering:** order channel (WhatsApp/Viber).
- **Per photo:** `lightSide` (left/right, auto-guessed, owner confirms).

The ❌ rows are a **dependency on the admin frontend**, not on this repo. Until
those editors exist, the JSON is seeded via Django admin or a script, and
`validateWorld()` plus `validatePieceMeta()` reject bad data at read time with
readable errors.

---

## 7. Caching and revalidation

| Data | Cache | Tag (always prefixed `${host}:`) |
|---|---|---|
| World | ISR 300s + webhook | `world` |
| Collections / collection | ISR 300s + webhook | `collections`, `collection:<slug>` |
| Piece | ISR 300s + webhook | `piece:<slug>` |
| Search index | ISR 3600s + webhook | `search` |
| Stock, quote, OTP, orders, checkout | **`no-store`, always** | n/a |

Every entry also carries `${host}:all`. The signed call is in
[BACKEND_UPGRADE.md 1.2](../BACKEND_UPGRADE.md) and works in `erp` mode; Django doesn't send it yet, so freshness is the ISR
window. Stock is always fetched live on the piece page and again right before
the WhatsApp/checkout action.

---

## 8. Security rules (frontend side)

- Backend credentials and service tokens exist only in server code (`server-only` import guard on `api-server.js` and drivers).
- The browser never talks to Django directly. It calls `/api/storefront/*` on our own origin, and that route allows only known paths and methods.
- Never cache anything per-shopper. Never put phone numbers in URLs or analytics.
- Images only from the store's own address (`/media/…`, `/assets/…`); the content security policy enforces it.
- Secrets (Back Room rewards) never gate prices, sizes, stock, legal info or checkout.

---

## 9. Backend hand-off list (what we need from `clothing/backend`, in order)

Not built in this repo. This is the request list for the backend work, so the
`storefront` driver can replace `erp`.

1. **`apps/storefront` read slice:** host → `Store` → tenant resolution, `StoreAPICredential` DRF authentication (constant-time compare against `secret_hash`), `world/`, `collections/`, `collections/<slug>/`, `pieces/<slug>/`, `stock/`, `search-index/`. Public-safe serializers only.
2. **Revalidation webhook** on Product / Variant / InventoryBalance / settings save → `POST <next>/api/revalidate` (HMAC).
3. **VAT-safe quote** (`checkout/quote/`) using the inclusive rule (`vat_amount_additive = 0` when prices include tax).
4. **Shopper OTP** (`CustomerOTPChallenge`, rate-limited, HMAC-peppered phone hash) and **`checkout/place/`** with an idempotency key and an order source/channel field.
5. **Payment adapters:** COD first, then Fonepay QR / eSewa / Khalti with real webhook verification.
6. **Orders, tracking, invoice PDF, returns** endpoints.
7. Infrastructure the spec assumes but the backend lacks: a cache (Redis), a task runner for reservation expiry, object storage/CDN for media.
8. Known spec fixes to carry: courier cutoff precedence `in_valley and (hour < 10 or (hour == 10 and minute <= 30))`; phone hashes via HMAC-SHA256 with a secret pepper.
