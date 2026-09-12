# Customer Reports (Phase 21)

Source: `apps/reports/selectors/customers.py`. Also see "Employee
Reports" and "Branch Reports" below for cross-domain reports that touch
customer data.

## Endpoints

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/reports/customers/` | `reports.customers.view` | Dashboard: total/new/active/returning/inactive |
| GET | `/api/v1/reports/customers/sales/` | `reports.customers.view` / `.export` | `?customer=` for one customer, or all |
| GET | `/api/v1/reports/customers/top/` | `reports.customers.view` | `?limit=` |
| GET | `/api/v1/reports/customers/segments/` | `reports.customers.view` | New / Returning / High Value / Inactive / No Recent Purchase |
| GET | `/api/v1/reports/customers/{id}/lifetime-value/` | `reports.customers.view` | See `REPORT_DEFINITIONS.md`'s CLV formula |

## Definitions

See `REPORT_DEFINITIONS.md`'s "Customer definitions" section for the
exact New/Active/Returning/Inactive formulas — repeated here would risk
drifting out of sync.

## Segmentation (spec section 39)

A small, fixed set of documented FILTERS — never an AI/ML segmentation
model. "High value" uses a configurable net-spend threshold (default
1000 in the tenant's currency) evaluated against the SAME period the
rest of the dashboard is showing.

## Privacy (spec section 38, 94)

Customer reports show only what a commercial sales report needs
(name, order count, spend, returns) — never `Customer.notes`,
`date_of_birth`, `tax_number`, or any other field this project already
treats as sensitive-PII behind `customers.notes.view` (Phase 11). RBAC
for these reports (`reports.customers.view`) is independent of that
field-level gate; a role holding `reports.customers.view` still never
sees those fields because this report simply never reads them.
