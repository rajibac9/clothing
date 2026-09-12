# Sales Reports (Phase 21)

Source: `apps/reports/selectors/sales.py`, `apps/reports/selectors/
products.py`. All KPI formulas: see `REPORT_DEFINITIONS.md`.

## Endpoints

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/reports/sales/` | `reports.sales.view` | `sales_summary()` — Gross/Discounts/Returns/Net/Tax/Other/Final + KPIs. `?compare=1` adds the previous-period comparison + growth %. |
| GET | `/api/v1/reports/sales/trend/` | `reports.sales.view` | `?group_by=day\|week\|month\|quarter\|year` |
| GET | `/api/v1/reports/sales/branches/` | `reports.sales.view` | Per-branch sales/orders/profit/returns/AOV |
| GET | `/api/v1/reports/sales/warehouses/` | `reports.sales.view` | Per-warehouse sales/units/profit |
| GET | `/api/v1/reports/sales/channels/` | `reports.sales.view` | POS vs Sales (see "Channels" below) |
| GET | `/api/v1/reports/sales/payment-methods/` | `reports.sales.view` | Successful PAYMENT transactions grouped by `PaymentMethod` |
| GET | `/api/v1/reports/sales/cashiers/` | `reports.sales.view` | Grouped by `SalesOrder.confirmed_by` |
| GET | `/api/v1/reports/sales/products/` | `reports.sales.view` / `.export` | Full per-product breakdown; `?export=csv` |
| GET | `/api/v1/reports/sales/products/top/` | `reports.sales.view` | `?sort_by=revenue\|units\|profit\|margin&limit=5\|10\|20\|50\|100` |
| GET | `/api/v1/reports/sales/products/worst/` | `reports.sales.view` | Same sort keys, ascending — never a subjective "bad product" label |
| GET | `/api/v1/reports/sales/categories/` | `reports.sales.view` | Per-category units/sales/profit/margin |
| GET | `/api/v1/reports/sales/brands/` | `reports.sales.view` | Per-brand products-sold/units/sales/profit/margin |
| GET | `/api/v1/reports/sales/variants/` | `reports.sales.view` | `?product=` — attributes come from Phase 07's own generic attribute system |

Common filters (where applicable): `?period=` (or `?date_from=&date_to=`),
`?branch=`, `?warehouse=`, `?category=`, `?brand=`, `?product=`.

## Channels (spec section 15)

Only two channels are ever populated today:

- **POS** — a `SalesOrder` linked to a `POSCart` (`apps.pos.services.
  checkout_pos_cart()`'s own orchestration).
- **Sales** — every other confirmed order (placed directly through the
  Sales API).

`ECOMMERCE` is a defined, ready-for-the-future bucket (matching this
project's "defined but unreachable" pattern) — it never appears with a
nonzero count because no e-commerce channel exists in this codebase yet.
When one is added, this report needs NO changes: it will simply start
appearing.

## Product / Category / Brand / Variant reports are GENERIC (spec sections 18, 24-25)

- Category/Brand grouping uses whatever `Category`/`Brand` a product
  actually has (Phase 06) — nothing fashion-specific is hard-coded.
- The variant report reads whatever attribute values Phase 07's generic
  `AttributeDefinition`/`ProductAttributeValue` system holds for a
  variant — Size/Color for apparel, or Storage/Capacity/Material/Weight/
  Edition for electronics/furniture/anything else. None of those names
  appear anywhere in the report code.

## Security

Every filter id (`branch`, `warehouse`, `category`, `brand`, `product`)
is resolved through `apps/reports/resolvers.py` — a cross-tenant id
404s, it is never silently accepted (Development Rule 12). See
`REPORT_SECURITY.md`.
