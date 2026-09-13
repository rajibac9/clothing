# API Integration (Phase 26)

## No separate "Phase 25" existed

The spec for this phase refers to "the centralized API layer created in
Phase 25." This repository's own git history has no Phase 25 — the
backend goes directly from Phase 24 (Settings) to this Phase 26 request.
Rather than inventing a Phase 25 deliverable that was never asked for,
this frontend treats the real, already-versioned backend contract
(`config/api/v1/urls.py`, all 24 apps) as that centralized API and
consumes it directly. This was surfaced to the user before implementation
began and is recorded here for anyone reading the history later.

## The one API client

`src/api/client.ts` — a single Axios instance:

- `baseURL` from `VITE_API_BASE_URL` (never hard-coded, spec section 84).
- `withCredentials: true` — required for the refresh-token cookie
  (see `AUTHENTICATION.md`).
- Request interceptor: attaches `Authorization: Bearer <token>` from
  `tokenStore.ts` (in-memory only) and `X-Tenant-ID` from
  `tenantStore.ts`, skipping both for `/auth/*` calls.
- Response interceptor: on a `401` (not from `/auth/login` or
  `/auth/token/refresh` themselves), a single shared in-flight refresh
  is awaited (so five concurrent 401s never fire five refresh calls),
  the original request is retried once with the new token, and if that
  still fails the session is force-ended via a registered callback
  (`registerSessionExpiredHandler`, wired to `AuthProvider`).
- Every failure is normalized into one `ApiError` class
  (`message`, `status`, `errors`) — no feature code ever touches a raw
  `AxiosError`.

## Response envelope

This backend wraps most single-object responses as
`{success, message, data}` (`common.mixins.SuccessEnvelopeMixin`) but
leaves paginated lists in DRF's own `{count, next, previous, results}`
shape, and — discovered only by testing live, not by reading source —
a few endpoints return a **bare, unwrapped list** even though they're
not paginated (`GET /settings/ecommerce/stores/`,
`GET /settings/ecommerce/stores/{id}/credentials/`,
`GET /settings/numbering/`). Each service function in
`src/api/services/*.ts` is typed and unwrapped to match its own
endpoint's real, verified shape — never a blanket assumption applied to
every endpoint.

## Feature services

One file per resource group under `src/api/services/`
(`products.ts`, `inventory.ts`, `sales.ts`, `settings.ts`, `pos.ts`, ...).
Each exports a plain object of typed async functions
(`productsApi.list()`, `productsApi.create()`, ...). No component or
hook calls `apiClient` directly — every call goes through one of these.

## Bugs found and fixed during live verification

This phase's contract was verified against the real running backend
(login → tenant context → dashboard → every settings section → several
list endpoints → POS product search), not just by reading serializer
source. That caught six real mismatches between the assumed and actual
wire shape, all fixed before this phase was considered done:

1. `UserSerializer.id` is a UUID string (`source="public_id"`), not the
   plain integer the frontend's own `User` type first assumed.
2. `GET /notifications/unread-count/` — a plain dict response is still
   wrapped by `SuccessEnvelopeMixin` into `{success, message,
   data: {count}}`; the frontend first assumed an unwrapped `{count}}`.
3. `GET /pos/products/search/` returns `{data: {products: [...]}}` (a
   named key, not a bare array or `{data: [...]}`) — the view's own
   comment explains why (a bare list would be mistaken for an
   already-paginated response by the envelope mixin).
4. `GET /settings/ecommerce/stores/` and its `/credentials/` endpoint
   return bare, unpaginated arrays, not `{count, results}`.
5. `CurrencySerializer` has no `is_active` field (dropped from the
   frontend's `Currency` type — it never rendered it anyway).
6. `SalesSettings.max_discount_percent`/
   `discount_approval_threshold_percent` and
   `PurchaseSettings.approval_threshold_amount` are nullable, not
   always a string — the corresponding form inputs now fall back to
   `""` rather than passing `null` into a controlled input.

Additionally, two small, additive **backend** configuration fixes were
required purely to let the two halves talk to each other at all (no app
code changed):

- `CORS_ALLOWED_ORIGINS` didn't include Vite's own dev port
  (`http://localhost:5173`) — added to `.env`/`.env.example` alongside
  the existing entries.
- `django-cors-headers`' default allowed-headers list doesn't know
  about this project's own `X-Tenant-ID` header — a real browser's
  preflight for any tenant-scoped request would fail before ever
  reaching Django. Fixed with one additive
  `CORS_ALLOW_HEADERS = [*default_headers, "x-tenant-id"]` in
  `config/settings/base.py`.

## Pagination, search, sort

`useListState()` (`src/hooks/useListState.ts`) is the one hook every
list page uses: debounced search, sortable-column ordering, and
page/page_size — always sent to the backend as query params, never
applied to an array already fetched into memory (spec sections 67-69).
