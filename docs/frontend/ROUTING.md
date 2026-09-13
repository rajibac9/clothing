# Routing (Phase 26)

`react-router-dom` v7, one `createBrowserRouter` tree in
`src/app/router/index.tsx`.

## Structure

```text
/login, /forgot-password, /reset-password   -- public
/app                                        -- ProtectedRoute + AppShell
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

Every top-level route branch has `errorElement: <RouteError />` — an
unexpected render error shows a professional recovery screen, never a
blank page or a raw stack trace (spec section 48).

## Code splitting

Route-level splitting is left to Vite's default dependency graph
analysis today (every feature page is already its own module); explicit
`React.lazy()` per route was not added in this pass since the initial
bundle (see `DEPLOYMENT.md`) is already small enough that splitting
further wasn't the highest-value next step — noted as a natural follow-
up once the product catalog/reports modules grow enough to justify it.
