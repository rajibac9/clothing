# Financial Reports (Phase 21)

Source: `apps/reports/selectors/financial.py` — thin wrappers over
`apps.accounting.services.reports`/`ar_ap` (Phase 17). **This is the
one domain where the underlying calculation is never re-derived here at
all** — only JSON-serialized.

## Endpoints

All gated by the spec's own explicitly "kept separate, sensitive"
`reports.financial.view` permission (never bundled with the ordinary
domain reports).

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/reports/financial/profit-loss/` | `apps.accounting.services.reports.profit_and_loss()` |
| GET | `/api/v1/reports/financial/balance-sheet/` | `balance_sheet()` — automatically resolves the business's current `FiscalYear` for the "Current Year Earnings" line |
| GET | `/api/v1/reports/financial/trial-balance/` | `trial_balance()` |
| GET | `/api/v1/reports/financial/cash-flow/` | See "Cash Flow" below |
| GET | `/api/v1/reports/financial/receivables/` | `apps.accounting.services.ar_ap.customer_receivable_balance()` per customer |
| GET | `/api/v1/reports/financial/payables/` | `supplier_payable_balance()` per supplier |
| GET | `/api/v1/reports/financial/tax/` | See "Tax Report" below |

## Why these are "thin wrappers"

`profit_and_loss()`/`balance_sheet()`/`trial_balance()` return raw
`Account` model instances embedded in their row dicts (perfectly fine
for Phase 17's own Python-to-Python callers). This app's own job is
exactly ONE thing: expand each `{"account": <Account>, ...}` row into a
JSON-safe `{"account_id": ..., "account_code": ..., "account_name": ...}`
shape before it ever reaches the API response. No number is
recalculated — `_serialize_account_row()` in `selectors/financial.py` is
the entire transformation.

**Assets = Liabilities + Equity always holds** in the balance sheet
response because `balance_sheet_report()` calls into Phase 17's own
`balance_sheet()` with the tenant's current fiscal year already resolved
— it never independently computes an equity figure.

## Cash Flow (spec section 49) — genuinely unavailable

Phase 17's accounting module has **no cash-flow report** at all (checked
before writing this endpoint). Rather than inventing a simplified
calculation the official accounting source doesn't itself support, this
endpoint returns:

```json
{"available": false, "reason": "Phase 17's accounting module does not yet include a cash-flow report — ..."}
```

## Accounts Receivable / Payable (spec sections 50-52) — no invoice model

This ERP has no invoice/bill model with a due date anywhere
(`apps.accounting.services.ar_ap`'s own docstring: "there is no invoice
engine anywhere in this ERP yet"). What IS returned is the real,
official OUTSTANDING BALANCE per customer/supplier, computed from the
posted ledger (`AccountingAccountMapping` → `ACCOUNTS_RECEIVABLE`/
`ACCOUNTS_PAYABLE`). The `invoice`/`due_date`/`days_overdue` columns
the spec's own suggested shape lists are simply not present — omitted,
not guessed at. If no AR/AP account mapping is configured for the
tenant yet, the response says `"available": false` with the reason,
rather than silently returning an empty (and misleading) list.

## Tax Report (spec section 63) — no tax-rate engine

This project has never built a tax-rate engine (every phase's own spec
explicitly forbade one) — `SalesOrder`/`SalesOrderLine` track a single
`tax_amount`, never a rate. `taxable_sales` and `tax_collected` ARE
real, aggregated figures; `tax_by_rate` is `null` with an explanatory
`note`.

## Matching the accounting source exactly (spec section 100)

`apps/reports/tests/test_financial_reports.py` posts a real journal
entry directly through Phase 17's own services and asserts the
reporting wrapper's numbers match EXACTLY — this is the test suite that
proves "the reporting result must agree with the accounting source."
