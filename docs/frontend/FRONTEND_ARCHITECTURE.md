# Frontend Architecture (Phase 26)

## Stack

React 19, TypeScript, Vite 8, React Router 7, TanStack Query 5, Axios,
React Hook Form + Zod, Tailwind CSS 4. Chosen to match the spec's own
recommendation exactly — no library was added that duplicates one this
project already needed (e.g. no separate date library beyond `date-fns`,
no second HTTP client, no second table/chart library).

## Location

```text
ERPFORNEPAL/
├── apps/            (Django backend, unchanged)
├── config/          (Django backend, unchanged)
└── frontend/        (this phase — a separate Vite project)
```

The backend was never modified to accommodate the frontend except two
minimal, additive `config/settings/base.py` changes discovered while
verifying the two halves actually talk to each other (see
`API_INTEGRATION.md`'s own "Bugs found" section) — no route, model, or
serializer was touched.

## Scope of this phase — what is deep vs. scaffolded

Phase 26's own spec asks for full production depth across sixteen
modules in one delivery. That is roughly the size of the entire 24-phase
backend, so this phase deliberately followed the "foundation + core
vertical slice" scoping agreed before implementation:

**Full depth** (real forms, mutations, detail pages, not just a list):
Dashboard, Products (+ Categories/Brands/Units), Inventory (balances,
transfers with a full create/approve/complete/cancel lifecycle, receive
stock, stock counts, warehouses), Settings (every Phase 24 section:
Business, Sales, Purchase, POS, Tax, Documents, Numbering, E-commerce
stores + credentials, User Preferences, Onboarding), and POS (a real
session-gated terminal: open register → search/scan → cart → checkout).

**Real, but a plain list/detail** (hits the actual backend endpoint,
paginated/searchable/sortable, no placeholder data — just without a
bespoke form or workflow UI yet): Sales Orders, Purchase Orders,
Customers, Suppliers, Employees, Expenses, Accounting (Chart of
Accounts), Returns, Documents, Notifications, Promotions, Loyalty.

**Honest placeholder** (nav entry exists, page explains why there's
nothing to show yet rather than faking data): E-commerce Orders — no
order-sync engine exists behind `Store`/`StoreAPICredential` yet (see
`docs/settings/ECOMMERCE_SETTINGS.md`), so there is no backend endpoint
to build this against.

This mirrors exactly how the backend itself was built — one bounded,
inspected, honestly-reported phase at a time — rather than guessing at
sixteen modules' worth of UI simultaneously.

## Layer structure

```text
pages/ (thin route wrappers, only for auth/error screens)
   ↓
features/<module>/ (the real page components + local hooks)
   ↓
api/services/<module>.ts (one function per endpoint, typed)
   ↓
api/client.ts (the ONE axios instance)
   ↓
Django/DRF backend
```

No component calls `axios` directly — every network call goes through a
named function in `src/api/services/`. `src/components/` never imports
from `src/features/`; the dependency direction only ever goes
`features → components`, never the reverse (`components/patterns/` is
the one exception: cross-feature reusable page shapes like
`ResourceListPage`/`CatalogListPage`, which take everything module-
specific as props/generics rather than importing a feature directly).

## Folder map

```text
src/
├── app/            router, providers (Query/Tenant), nav config
├── auth/           AuthContext (login/logout/session bootstrap)
├── permissions/     useCan(), <Can>
├── api/            client.ts, tokenStore.ts, tenantStore.ts, services/*.ts
├── components/
│   ├── ui/         Button, Input, Modal, Badge, Toast, ...
│   ├── tables/     DataTable (the one list-table implementation)
│   ├── layout/     AppShell, Sidebar, Topbar, PageHeader, ...
│   └── patterns/   ResourceListPage, CatalogListPage, ProductPicker
├── features/       one folder per business module
├── hooks/          useListState, useDebouncedValue
├── types/          one file per API resource group
└── utils/          format.ts, apiError.ts, statusVariant.ts, cn.ts
```

See `ROUTING.md`, `API_INTEGRATION.md`, `STATE_MANAGEMENT.md`,
`PERMISSIONS.md`, `DESIGN_SYSTEM.md`, `AUTHENTICATION.md`, `POS.md`,
`ECOMMERCE.md` for each layer's own detail.
