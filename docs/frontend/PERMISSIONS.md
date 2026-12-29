# Frontend Permissions (Phase 26)

## Single source of truth

`GET /tenants/current/` (Phase 04 spec section 49) returns the current
user's role, roles, and full effective permission-code list for the
active tenant in one call — `TenantProvider` fetches this once per
tenant switch and holds it in context. The frontend never computes
authorization itself; it only reads what the backend already decided.

## `useCan()` / `<Can>`

```tsx
const { can, canAny } = useCan();
if (can("products.product.create")) { ... }

<Can code="products.product.create"><Button>Add Product</Button></Can>
<Can code={[PERMISSIONS.accountingAccount.view, PERMISSIONS.accountingReport.view]}>...</Can>
```

Used to hide sidebar sections/items (`app/config/navigation.ts` is
filtered through this before rendering), disable/hide buttons, and gate
routes (`<RequirePermission>`, see `ROUTING.md`).

## `constants/permissions.ts`

A typed mirror of the real RBAC catalog transcribed from
`apps/roles/management/commands/seed_rbac.py` — exists only so a
permission code is a checked constant (`PERMISSIONS.product.create`)
instead of a bare string repeated across the codebase. It is explicitly
documented as a mirror, never a second source of truth: if a permission
code here doesn't match what the backend actually returns, the guarded
UI simply stays hidden (the safe failure direction), and the fix is to
update this file to match the backend, never the reverse.

## Platform admins

`user.is_platform_admin` (from `/auth/me/` and the login) decides which area the
app opens with, and nothing else. Inside a shop such a person gets every
permission code from `/tenants/current/`, so pages need no special case. What
only the platform may do (switch couriers, enter statements, pause a shop) lives
in `/platform`, not behind a condition in a shop's page.

## The one hard rule

**Frontend permissions are UX protection, not security** (spec section
50, restated project-wide as a Development Rule across the whole
backend). Every single mutating endpoint re-checks the same permission
server-side regardless of what `useCan()` returns — a tampered or stale
frontend state can at worst show a button that then gets a real 403
back from the API, never an actual bypass. This was true before this
phase and remains true after it; the frontend adds nothing to the
authorization boundary, only to what the user sees.
