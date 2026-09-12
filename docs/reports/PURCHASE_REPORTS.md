# Purchase & Supplier Reports (Phase 21)

Source: `apps/reports/selectors/purchasing.py`.

## Endpoints

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/reports/purchases/` | `reports.purchases.view` | Purchase orders/value, received quantity, outstanding purchases |
| GET | `/api/v1/reports/purchases/trend/` | `reports.purchases.view` | `?group_by=day\|week\|month\|quarter\|year` |
| GET | `/api/v1/reports/suppliers/` | `reports.suppliers.view` / `.export` | Per-supplier purchase value/orders/outstanding |
| GET | `/api/v1/reports/suppliers/performance/` | `reports.suppliers.view` | Volume, average cost, delivery performance |

Filters: `?supplier=`.

## "Counted" purchase orders

Any `PurchaseOrder` whose status is SUBMITTED or later (SUBMITTED,
APPROVED, SENT, PARTIALLY_RECEIVED, RECEIVED, CLOSED) — DRAFT and
CANCELLED are excluded, the same posture Sales reports use for
`SalesOrder`.

## Outstanding Purchases

`PurchaseOrder`s in status SENT or PARTIALLY_RECEIVED — a real
commitment that hasn't been fully received yet.

## Returns to Supplier

`None` — this ERP has no supplier-return workflow (only customer
returns exist, Phase 15). Rather than approximating this from an
unrelated model, the field is explicitly `null` with the reason
documented in code, per spec section 87.

## Supplier Performance — delivery dates (spec section 36)

Computed **only** for purchase orders that have BOTH an
`expected_delivery_date` (`PurchaseOrder`) AND at least one POSTED
`GoodsReceipt` (whose `receipt_date` becomes the "actual" delivery date).
Every other PO is excluded from the average delay/on-time-rate — never
guessed at when the dates simply aren't there.

`average_purchase_cost` is the average PO value across counted orders
in the period (not a per-unit cost) — a plain, documented interpretation
of the spec's own "Average Purchase Cost" metric.
