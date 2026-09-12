# Report Security (Phase 21)

## RBAC permission catalog

Extends the Phase 04 placeholders (`reports.sales`, `reports.inventory`,
`reports.financial` already existed; never renamed — Development Rule
18). All actions are `view`/`export` except `reports.dashboard.view` and
`reports.advanced.view` (view-only — see below).

```text
reports.dashboard.view
reports.sales.view / .export
reports.inventory.view / .export
reports.purchases.view / .export
reports.customers.view / .export
reports.suppliers.view / .export
reports.expenses.view / .export
reports.financial.view / .export      (kept separate — sensitive)
reports.payments.view / .export
reports.returns.view / .export
reports.employees.view / .export
reports.promotions.view / .export
reports.loyalty.view / .export
reports.branches.view / .export
reports.advanced.view                  (gates the PROFIT-sensitive dashboard slice)
```

The spec's own flat `reports.export`/`reports.advanced.view` (2-segment)
names are reshaped into the project's `<module>.<resource>.<action>`
convention — `reports.export` becomes a `.export` action on EACH
resource (so export can be granted per-domain, e.g. a role that can
export sales but not financial data), the same reshaping precedent this
project has applied to every other 2-segment spec-suggested code since
Phase 06.

## Role grants (summary — see `apps/roles/management/commands/seed_rbac.py` for the authoritative list)

| Role | Gets |
|---|---|
| STORE_OWNER | everything (via the existing `NON_PLATFORM_MODULES` grant) |
| STORE_MANAGER | `reports.dashboard.view` + `reports.advanced.view` + VIEW on every domain resource (already has `.export` on sales/inventory from a Phase 04-era grant) |
| SALES_MANAGER | dashboard, sales (incl. `.export`, pre-existing), customers, returns, promotions, loyalty |
| INVENTORY_MANAGER | dashboard, inventory (pre-existing), purchases, suppliers |
| ACCOUNTANT | dashboard, `reports.advanced.view`, financial (pre-existing, full), expenses, payments, purchases, suppliers, returns |
| CASHIER | `reports.dashboard.view` **only** — never a domain-specific resource, never `.advanced` |
| EMPLOYEE (baseline) | none |

## Cashier restriction (spec section 68) — verified by test

A Cashier's dashboard response never contains a `"profit"` key or a
`"receivables_payables"` section — `DashboardView` only includes those
when the caller ALSO holds `reports.advanced.view` (checked via
`apps.roles.engine.has_permission()`, never inferred from a role name).
See `apps/reports/tests/test_permissions.py::test_cashier_sees_dashboard_but_not_financial`.

## Filter security (spec section 65) — never trust a frontend filter

Every filter that names another entity (`branch`, `warehouse`,
`category`, `brand`, `product`, `customer`, `supplier`, `employee`,
`payment_method`) is resolved through `apps/reports/resolvers.py`
BEFORE it ever reaches a selector. Each resolver scopes its lookup to
`Model.objects.for_tenant(tenant)` — a well-formed id belonging to a
DIFFERENT tenant 404s, exactly like every other app in this project
(Development Rule 12). See `apps/reports/tests/test_security.py` for the
malicious cross-tenant filter tests.

## Tenant isolation (spec section 70)

Every selector takes `tenant` as an explicit, required argument and
every query filters by it (directly, or via `business__tenant=`/
`item__product__tenant=`/etc. depending on the target model's own
ownership chain) — there is no "aggregate across tenants" code path
anywhere in this app.

## No per-branch row-level RBAC (a deliberate, documented scope decision — spec section 69)

This project's RBAC (Phase 04) has never been row/branch-scoped in any
of the 20 prior phases — every permission, once granted, is TENANT-wide.
Building a first-of-its-kind branch-level authorization layer is outside
this phase's scope. Branch reports support a `?branch=` FILTER (so a
manager's own dashboard/link can be scoped to their branch by URL), but
enforcing that a Branch Manager can ONLY ever request their own branch
is left for a future phase that introduces real branch-scoped RBAC. See
`apps/reports/selectors/branches.py`'s own module docstring.

## Export security (spec section 82)

See `REPORT_EXPORTS.md`.

## Audit (spec section 93)

Every CSV export is logged via this project's standard structured-
logging convention (`logger.info("reports.export", extra={...})`,
`erpfornepal.reports` logger) — never a new audit-log model, consistent
with how every other phase in this project records an "audit" event.
