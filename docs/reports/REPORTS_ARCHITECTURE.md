# Reports & Analytics — Architecture (Phase 21)

## Core principle

Reports are a **read-only consumer** of ERP data. `apps/reports` owns
**no models** and **no migrations that create tables** — every number it
returns is computed, on demand, from data that already exists in Sales,
Inventory, Purchasing, Customers, Returns, Expenses, Accounting,
Payments, Employees, Promotions, and Loyalty. Nothing in this app ever
creates a `SalesOrder`, adjusts `InventoryBalance`, posts a
`JournalEntry`, or writes to any other app's tables.

```text
                 EXISTING ERP DATA
                       │
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
      SALES        INVENTORY       ACCOUNTING  ...
        │              │              │
        └──────────────┼──────────────┘
                       ↓
               REPORTING ENGINE  (apps/reports)
                       │
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
     DASHBOARD       REPORTS        EXPORTS
```

## Layout

```text
apps/reports/
├── dates.py            # business-timezone-aware Period resolution + safe_divide/safe_percentage/calculate_growth
├── params.py            # query-param parsing (period, top-N, allowlisted sort) — never raw client input reaches the ORM
├── constants.py          # allowlists (sort fields, max export rows, top-N choices)
├── resolvers.py          # "never trust a client-supplied id" resolution (Development Rule 12)
├── exports.py            # CSVExportMixin + rows_to_csv_response()
├── selectors/            # one module per domain — pure functions, DB-aggregated, no models of their own
│   ├── sales.py, products.py, inventory.py, purchasing.py, customers.py,
│   │ returns.py, expenses.py, financial.py, payments.py, employees.py,
│   │ promotions.py, loyalty.py, branches.py, dashboard.py
├── views/                # one thin APIView per report — resolves filters, calls a selector, returns the result
└── urls.py
```

There is deliberately no `apps/reports/models.py` with real tables:
this phase has nothing of its own to persist. "Report configuration/
preferences" (spec section 5) is limited in this phase to filter query
parameters — no saved-report-preference model was needed yet.

## The `Period` object

Every report that has a date axis is built around `apps.reports.dates.
Period` — resolved once, per request, via `resolve_period_from_request()`
(in `params.py`), which reads `?period=` (one of the named presets) or
`?date_from=&date_to=` for a custom range. See `REPORT_DEFINITIONS.md`
for the exact preset boundaries and the business-timezone handling.

`Period.previous()` returns the immediately-preceding period of the
same length, which is how every "comparison" (spec section 8) is
computed — never a hard-coded "30 days ago".

## Selectors are the only place a query is written

A selector function:

1. takes `tenant` (and sometimes `business`) plus already-RESOLVED
   filter objects (a real `Branch`, `Category`, etc. — never a raw id);
2. builds ONE (or a small, fixed number of) database-aggregated
   queries (`Sum`, `Count`, `annotate`, `values().annotate()`) — never
   `Model.objects.all()` iterated and summed in Python;
3. returns a plain `dict`/`list[dict]` — JSON-serializable, Decimal-safe,
   with every ratio/percentage computed via `safe_divide()`/
   `safe_percentage()` so a zero denominator can never raise.

Views never build a query themselves — they only resolve filters and
call exactly one selector function.

## Reusing the official calculation from each domain

- **Inventory value / COGS**: `Product.cost_price` — the same
  "best-effort" field Phase 17's own posting engine reads (see
  `apps.accounting.services.posting`'s own docstring). No FIFO/weighted-
  average valuation engine exists in this project, so none is invented
  here either.
- **P&L / Balance Sheet / Trial Balance**: thin wrappers around
  `apps.accounting.services.reports.{profit_and_loss,balance_sheet,
  trial_balance}` — the ONLY change made in `apps/reports` is
  serializing the raw `Account` model instances those functions return
  into JSON-safe `account_id`/`account_code`/`account_name` fields.
- **AR / AP**: thin wrappers around `apps.accounting.services.ar_ap`.
- **Promotions / Loyalty**: read `PromotionUsage`/`LoyaltyPointTransaction`
  directly — the immutable ledgers those phases already built.

See `REPORT_DEFINITIONS.md` for the exact formula behind every KPI, and
each domain's own `*_REPORTS.md` for that domain's specific reports,
filters, and known limitations.

## What Reports deliberately does NOT do

- It never modifies transactional data (spec section 3, 5) — every
  selector is a pure read.
- It never invents a number a source module doesn't already compute —
  see `REPORT_DEFINITIONS.md`'s "Single Source of Truth" list and each
  domain doc's own "Known limitations" section for the handful of
  reports (Cash Flow, AR/AP aging by due date, Tax by rate) this project
  genuinely cannot produce yet, and why.
- It does not implement AI/ML analytics (spec section 91-92) — the
  dashboard's "insights" are small, deterministic, plainly-labeled facts
  (e.g. "Sales increased 12% compared with the previous period"), never
  a prediction or a subjective claim.

## Multi-tenant / RBAC

Every view resolves `request.tenant` (set by the existing tenant-context
middleware, Phase 02) and requires a specific `reports.<domain>.view`
permission via the existing Phase 04 RBAC engine — see
`REPORT_SECURITY.md` for the full permission catalog and role grants.
