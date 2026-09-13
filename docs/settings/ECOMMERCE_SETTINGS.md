# E-Commerce Settings (Phase 24)

Genuinely new — no prior phase built any of this. Scaffolding only
(spec section 53: "publishing logic belongs to the product/e-commerce
integration layer... settings only control behavior") — no sync engine,
no publishing pipeline, no actual storefront API client exists.

## Tenant-wide toggles — `EcommerceSettings`

```http
GET/PATCH /api/v1/settings/ecommerce/
```

`enabled`, `auto_publish_products`, `require_publish_approval`.

## Multiple connected stores — `Store` (spec sections 52, 84)

```http
GET/POST         /api/v1/settings/ecommerce/stores/
GET/PATCH/DELETE /api/v1/settings/ecommerce/stores/{id}/
```

`domain` is globally unique (a real domain can only ever point at one
storefront) — every other field is tenant-scoped like any other
`BusinessOwnedModel`. `inventory_sync_mode`
(`REAL_TIME`/`PERIODIC`/`MANUAL`) and `price_sync_mode`
(`ERP_PRICE`/`WEBSITE_SPECIFIC`/`PRICE_LIST`) are STORED CHOICES with no
engine behind them yet (spec sections 54-55's own "only expose modes
actually supported by the integration architecture" — none are,
honestly, so all three values exist as a schema-ready enum rather than
a false claim of real-time sync).

## Multi-brand tenants (spec section 85)

Nothing here assumes one brand per tenant — `Store`/`EcommerceSettings`
are scoped to the BUSINESS, and `apps.products.models.Brand` (Phase 06)
already supports any number of brands per tenant, completely
independent of how many `Store`s exist. A "default catalog per store"
concept was NOT implemented — no catalog/product-list-selection model
exists distinct from Category/Brand, so a store's catalog is implicitly
"every product this tenant has," documented rather than half-built.

## API credentials — `StoreAPICredential` (spec section 57)

```http
GET/POST /api/v1/settings/ecommerce/stores/{id}/credentials/
POST     /api/v1/settings/ecommerce/stores/{id}/credentials/{cid}/revoke/
```

- The raw secret (`secrets.token_urlsafe(32)`) is generated ONCE, at
  creation, and returned in THAT response only
  (`StoreCredentialCreatedSerializer`) — never stored (only its SHA-256
  `secret_hash` is persisted) and never retrievable again.
- `key_id` (the public half) is always safe to display/log.
- Revocation (`is_active=False`, `revoked_at`, `revoked_by`) is
  permanent — there is no "un-revoke"; rotation is "revoke, then create
  a new credential."
- Gated behind its OWN permissions (`settings.store_credential.
  view/create/manage`), never the general `settings.setting.*` —
  connected-website API keys are meaningfully more sensitive than an
  ordinary configuration flag (spec section 75).
