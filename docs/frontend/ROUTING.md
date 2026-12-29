# Routing (Phase 26)

`react-router-dom` v7, one `createBrowserRouter` tree in
`src/app/router/index.tsx`.

## Structure

```text
/login, /forgot-password, /reset-password   -- public
/platform                                   -- ProtectedRoute + PlatformShell: all shops, from outside
  /platform/shops, /platform/shops/new, /platform/shops/:id
  /platform/courier-money
/app                                        -- ProtectedRoute + TenantProvider + AppShell: one open shop
  /app/dashboard
  /app/products, /app/products/new, /app/products/:id, /app/products/:id/edit
  /app/products/categories, /app/products/brands, /app/products/units
  /app/inventory, /app/inventory/receive
  /app/inventory/transfers, /app/inventory/transfers/new, /app/inventory/transfers/:id
  /app/inventory/counts, /app/inventory/warehouses
  /app/sales, /app/sales/:id, /app/sales/returns
  /app/pos
  /app/purchases, /app/purchases/:id
  /app/customers, /app/customers/:id
  /app/suppliers, /app/suppliers/:id
  /app/employees
  /app/expenses
  /app/accounting
  /app/reports
  /app/notifications
  /app/documents
  /app/promotions
  /app/loyalty
  /app/ecommerce/stores, /app/ecommerce/orders
  /app/settings/*  (nested: business/sales/purchase/pos/tax/documents/numbering/ecommerce/preferences)
```

## Two areas, one sign-in page

`LoginPage` sends a platform admin (`user.is_platform_admin`) to `/platform` and
everybody else to `/app/dashboard`. `PlatformShell` sends anybody who is not one
back to `/app`; the server refuses `/api/v1/platform/*` to them anyway.

`TenantProvider` exists only inside `/app`, so nothing in `/platform` names an
open shop. A platform admin opens a shop from its page (`useOpenShop`): the shop
is remembered as `erp.openShop`, apart from the `erp.lastTenantId` of an owner on
the same computer, and forgotten on "Leave the shop" and on signing out. Going to
`/app` with no shop open leads to the list of shops. While they are inside,
`VisitBar` stands above every page, and the backend records the visit.

## Two layers of protection

1. **`<ProtectedRoute>`** — wraps the entire `/app` subtree. Not
   authenticated → redirect to `/login`, remembering the attempted
   location so login returns the user there.
2. **`<RequirePermission code="...">`** — wraps an individual route's
   element. Renders a real 403 page (`pages/errors/AccessDenied.tsx`),
   never a silent redirect, when the current tenant's permission list
   (from `TenantProvider`, itself from the backend's own
   `GET /tenants/current/`) doesn't include the required code.

Both are UX only — every one of these checks is re-enforced server-side
regardless of what the frontend renders (see `PERMISSIONS.md`).

## Error boundaries

Every top-level route branch has `errorElement: <RouteError />`, and the
pages inside a shell have their own (`inside()` in the router): a page that
breaks says so in its place, and the menu stays. Never a blank page or a
stack trace.

## Code splitting

Every page is its own file (`page()` in the router, `React.lazy`), loaded
when it is first opened.
