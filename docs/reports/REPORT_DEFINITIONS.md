# Report Definitions (Phase 21)

Every formula below is implemented in exactly ONE place (cited) and
reused everywhere the same figure appears — the same KPI never means
something different in two different reports.

## Date/time handling (spec section 73)

`apps.reports.dates.resolve_period()` resolves every named preset
(`today`, `yesterday`, `this_week`, `last_week`, `this_month`,
`last_month`, `this_quarter`, `last_quarter`, `this_year`, `last_year`,
`custom`) against the **business's own timezone** — `Tenant.timezone`
(Phase 02), never the server's local time or a hard-coded UTC assumption.
"Today" means today in Kathmandu for a Kathmandu-timezone tenant even if
the server itself runs in UTC.

- **Week** starts on **Monday** (ISO convention).
- **Quarters** are calendar quarters (Jan–Mar / Apr–Jun / Jul–Sep / Oct–Dec).
- Models with a `DateField` (`SalesOrder.order_date`, `Expense.
  expense_date`, `PurchaseOrder.order_date`, ...) are filtered directly
  against `Period.start_date`/`end_date` (plain dates, no timezone
  conversion needed once the boundary date is correctly resolved).
- Models with a `DateTimeField` (`StockMovement.occurred_at`,
  `PaymentTransaction.initiated_at`, `PromotionUsage.used_at`, ...) are
  filtered against `Period.start_at`/`end_at` — timezone-aware UTC
  datetimes derived from the business-local midnight boundaries
  (`end_at` is exclusive: midnight at the start of the day *after*
  `end_date`).

## Comparison periods (spec section 8)

`Period.previous()` returns the immediately-preceding period of the
SAME length — "this month" compares against the prior calendar month,
"this week" against the prior 7 days. Never a fixed "30 days ago".

`calculate_growth(current, previous)` (`apps/reports/dates.py`) returns
`None` — never `Infinity`/`NaN` — when `previous` is zero. Every growth
percentage in this app goes through this one function.

## Net Sales (the single most important, most-reused definition)

```text
Gross Sales   = SUM(line_subtotal) for every COUNTED sales order line
                (quantity × unit_price, before discount/tax)
Discounts     = SUM(line.discount_amount) + SUM(order.discount_amount)
Returns       = SUM(completed SalesReturn.total_refund_amount)
Net Sales     = Gross Sales − Discounts − Returns
Tax           = SUM(line.tax_amount) + SUM(order.tax_amount)
Other Charges = SUM(order.shipping_amount) + SUM(order.other_charges)
Final Sales   = Net Sales + Tax + Other Charges
```

Implemented once, in `apps.reports.selectors.sales.sales_summary()`.
Every OTHER report that shows "net sales"/"sales" for a product,
category, brand, branch, or customer uses this SAME subtraction order
(`apps.reports.selectors.products.product_sales_report()` explicitly
re-derives it per product using the identical formula, rather than a
narrower "gross minus discount only" figure, specifically so the sum of
every product's net sales agrees with the order-level total).

**Included**: any `SalesOrder` whose status is CONFIRMED or later
(CONFIRMED, PROCESSING, PARTIALLY_FULFILLED, FULFILLED, CLOSED) — see
`COUNTED_STATUSES` in `apps/reports/selectors/sales.py`.
**Excluded**: DRAFT, CANCELLED.
**Date basis**: `SalesOrder.order_date`.
**Source module**: Phase 12 (Sales), Phase 15 (Returns) for the
returns subtraction, Phase 19 (Promotions) for any promotion discount
already folded into `discount_amount` by confirm time.

## Gross Profit / Margin %

```text
Cost of Goods Sold (COGS) = SUM(quantity × product.cost_price)
                              for the same COUNTED lines as Net Sales
Gross Profit = Net Sales − COGS
Margin %     = Gross Profit / Net Sales × 100   (via safe_percentage())
```

`Product.cost_price` is used — the exact same "best-effort, live,
current cost" field Phase 17's own automatic posting engine uses for
COGS (see `apps.accounting.services.posting`'s own docstring). This
project has no FIFO/weighted-average inventory valuation engine, so
none is invented here. `margin_percent` is `None` (never `NaN`/
`Infinity`) when Net Sales is zero.

## Average Order Value (AOV)

```text
AOV = Net Sales / COUNT(orders in COUNTED_STATUSES)
```

`None` when there are zero counted orders in the period — never a
`ZeroDivisionError`.

## Return Rate

```text
Return Rate % = Returned Sales Value / Sales Value × 100
```

"Sales Value" is `sales_summary()`'s own `gross_sales` for the identical
period/branch/warehouse scope — never a second, independently-computed
sales figure. Implemented in
`apps.reports.selectors.returns.returns_summary()`.

## Inventory Value

```text
Inventory Value = SUM(on_hand_quantity × item.product.cost_price)
                   across every active InventoryBalance
```

The exact same `cost_price` field Phase 17 uses — never a second
valuation engine. See `INVENTORY_REPORTS.md` for the low-stock/
out-of-stock/aging reports built on top of this.

## Inventory Turnover

```text
Inventory Turnover = COGS (for the period) / Average Inventory Value
```

"Average Inventory Value" is approximated as the **current** inventory
value — this project keeps no periodic (opening/closing) inventory-value
history, so a true `(opening + closing) / 2` average cannot be
reconstructed. This is a documented simplification (spec section 87's
own explicit permission to expose a limitation rather than invent data),
returned alongside a `note` field in the API response itself.

## Customer definitions

- **New customer**: `Customer.created_at` falls inside the period.
- **Active customer**: has at least one COUNTED `SalesOrder` inside the
  period.
- **Returning customer**: is active in the period AND also has a
  COUNTED order strictly BEFORE the period started.
- **Inactive customer**: `total_customers − active_customers` for the
  period (a customer with no purchase in the window, regardless of their
  stored `Customer.status`).
- **High value** (a `customer_segments()` filter, spec section 39): net
  spend in the period ≥ a configurable threshold (default 1000, in the
  program's currency) — a plain, documented filter, never an ML
  segmentation model.

## Customer Lifetime Value (spec section 40)

```text
CLV = Net Spend To Date / Tenure (months since Customer.created_at)
```

Returned with `"is_estimate": true` and an explicit note — a
**historical average**, never presented as exact accounting data or a
predictive figure.

## Promotion ROI (spec section 57)

```text
Promotion ROI = Revenue Generated (SalesOrder.total_amount on orders
                 where the promotion's usage was recorded) / Discount Given
```

A plain, documented ratio — **not** a claim of causal marketing
attribution. This project records which sale a promotion's usage
attached to (Phase 19's `PromotionUsage`), not what the customer would
have paid in the promotion's absence.

## Loyalty figures (spec section 59)

Read directly from Phase 20's own immutable `LoyaltyPointTransaction`
ledger and the `LoyaltyAccount.points_balance` projection it guarantees
stays in sync — never independently recomputed:

```text
Points Earned    = SUM(points) for EARN + BONUS transactions in the period
Points Redeemed  = -SUM(points) for REDEEM transactions in the period
Points Expired   = -SUM(points) for EXPIRATION transactions in the period
Outstanding Points = SUM(LoyaltyAccount.points_balance) — the live projection
```

## Single Source of Truth (spec section 86) — the "never recompute" list

| Value | Owned by | Reports only ever... |
|---|---|---|
| Inventory value / COGS | Phase 06 (`Product.cost_price`) | reads it |
| P&L / Balance Sheet / Trial Balance | Phase 17 (`apps.accounting.services.reports`) | wraps + JSON-serializes the account rows |
| AR / AP balances | Phase 17 (`apps.accounting.services.ar_ap`) | wraps |
| Payments / refunds | Phase 14 (`PaymentTransaction`) | aggregates |
| Promotion discounts / usage | Phase 19 (`PromotionUsage`) | aggregates |
| Loyalty points | Phase 20 (`LoyaltyPointTransaction`) | aggregates |

## Known, documented limitations (spec section 87 — never silently approximated)

- **Cash Flow**: Phase 17 has no cash-flow report at all. `GET /reports/
  financial/cash-flow/` returns `{"available": false, "reason": ...}`
  rather than inventing a simplified calculation the accounting module
  itself does not support.
- **AR/AP aging by "days overdue"**: this ERP has no invoice/bill model
  with a due date anywhere (`apps.accounting.services.ar_ap`'s own
  docstring). The outstanding BALANCE per customer/supplier is real and
  returned; the aging-bucket/days-overdue columns are omitted, not
  guessed at.
- **Tax by rate**: `SalesOrder`/`SalesOrderLine` track a single
  `tax_amount`, never a tax rate (this project has never built a tax-rate
  engine). Taxable sales and tax collected ARE returned; "tax by rate"
  is `None` with an explanatory note.
- **Inventory aging**: `StockMovement` rows carry no per-unit cost/lot
  identity, so a true FIFO-lot age cannot be reconstructed. The age
  bucket used is "days since the most recent stock-INCREASING movement"
  for that balance — a documented approximation, never a fabricated
  purchase date.
- **Supplier delivery performance**: computed ONLY from purchase orders
  that have BOTH an `expected_delivery_date` and at least one posted
  `GoodsReceipt` — every other PO is excluded from the average rather
  than guessed at.
