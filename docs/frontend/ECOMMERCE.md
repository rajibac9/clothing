# E-commerce (Phase 26)

## What exists on the backend (Phase 24)

`EcommerceSettings` (tenant-wide enable/auto-publish/approval flags),
`Store` (one row per connected website, sync-mode enums), and
`StoreAPICredential` (key/secret pairs, secret shown once at creation,
revocation only). No product-publishing pipeline, no inventory/price
sync engine, and no order-ingestion endpoint exist behind these models
yet — Phase 24's own documentation
(`docs/settings/ECOMMERCE_SETTINGS.md`) states this plainly.

## What this phase built

- `Settings → E-commerce` (`EcommerceSettingsPage`) — the tenant-wide
  toggles, plus the store list/connect/remove flow and the API-key
  management modal (generate once, copy the secret, revoke), shared via
  `StoresPanel`.
- `E-commerce → Stores` (`EcommerceStoresPage`) — the same `StoresPanel`
  surfaced from the main navigation too, since a store is as much an
  operational object as a settings one.
- `E-commerce → Orders` (`EcommerceOrdersPage`) — an honest empty state
  explaining that no order-sync engine exists yet, rather than a fake or
  silently-broken page. It starts working the moment that backend
  capability ships, with no frontend change needed beyond swapping in a
  real list query.

## Multi-store / multi-brand (spec sections 38, 76)

`Store` has no assumed cardinality — the list page renders however many
stores a tenant has connected, and nothing in the UI assumes exactly
one. Product publishing status, sync status, and per-store product
assignment (spec sections 39-40) were not built because there is no
backend field or endpoint to reflect yet (Phase 24 was explicit that
`inventory_sync_mode`/`price_sync_mode` are "modes with no engine behind
them yet" — labeling a status the frontend can't honestly report would
be worse than not showing it).

## Error recovery (spec section 82)

Not applicable yet in the same sense the spec means it (a live sync
failing mid-flight) — since no sync operation exists to fail. The
principle it asks for is already how this whole app is built: every API
call goes through the shared `ApiError` normalization and a failed
mutation never blocks the rest of the app (see `API_INTEGRATION.md`,
`DESIGN_SYSTEM.md`'s error-state section).
