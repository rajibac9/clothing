# 0004: One data contract, three backend drivers

- Status: Accepted
- Date: 2026-12-20
- Deciders: engineering

## Context
The backend spec describes `apps/storefront` (public-safe, store-key auth,
host-resolved). It does not exist. The live backend exposes only staff
endpoints (JWT + `X-Tenant-ID` + RBAC). We want to use the real backend now,
not after the backend work, and we do not want to rewrite pages when
`apps/storefront` arrives. Full audit: `docs/BACKEND_INTEGRATION.md`.

## Decision
Pages call only `src/lib/api-server.js`, which returns DTOs defined in
`src/lib/contracts.js`. A driver, selected by `BACKEND_MODE`, fills them:

- `fixtures`: offline JSON, for CI and visual tests.
- `erp`: the existing staff API through a read-only service account, server-side only, one tenant per deployment; **read only, no checkout**.
- `storefront`: the target contract (backend spec §12.2) with `StoreKey` auth and host resolution.

Drivers whitelist fields into DTOs; nothing passes through raw. Checkout UI
is enabled only when the driver supports it. Until then, order intent is
WhatsApp (per piece and whole bag).

## Consequences
- Real data from day one; the swap to `storefront` is an env change.
- The `erp` driver holds a staff credential on the server. Its role must be
  read-only and exclude cost visibility. Compromise of the Next server exposes
  catalogue reads for one tenant, not writes.
- The `erp` driver walks full product lists to build a slug index. That suits
  boutique catalogues but is a reason to land `apps/storefront` before large ones.

## Evidence / verification
G1a: identical DTO snapshots from `fixtures` and `erp` for the same seeded
products; redaction unit tests (no cost, no on-hand, cap 10).
