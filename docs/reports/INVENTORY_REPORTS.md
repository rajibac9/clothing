# Inventory Reports (Phase 21)

Source: `apps/reports/selectors/inventory.py`.

## Endpoints

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/reports/inventory/` | `reports.inventory.view` | Dashboard: total products/SKUs/units, inventory value, low-stock/out-of-stock/overstock counts |
| GET | `/api/v1/reports/inventory/low-stock/` | `reports.inventory.view` | Only balances with a CONFIGURED `reorder_level > 0` |
| GET | `/api/v1/reports/inventory/out-of-stock/` | `reports.inventory.view` | `?category=&brand=` filters, includes last-sold date |
| GET | `/api/v1/reports/inventory/movements/` | `reports.inventory.view` | `?product=&warehouse=&period=` — reads `StockMovement` directly |
| GET | `/api/v1/reports/inventory/aging/` | `reports.inventory.view` | Buckets: 0-30 / 31-60 / 61-90 / 91-180 / 180+ / unknown |
| GET | `/api/v1/reports/inventory/turnover/` | `reports.inventory.view` | `COGS / Average Inventory Value` |

Filters: `?warehouse=`, `?branch=`.

## Inventory Value (spec section 27)

`SUM(on_hand_quantity × item.product.cost_price)` — the exact same
"official" cost field Phase 17's own posting engine uses. No second
valuation engine (FIFO/weighted-average) exists in this project.

## Low Stock (spec section 28)

**Only** balances with a genuinely configured `reorder_level > 0` are
ever considered — a balance with no reorder rule configured is never
guessed at or silently treated as "low" just because its quantity looks
small.

## Out of Stock (spec section 29)

`on_hand_quantity <= 0`, with the last SALE movement's `occurred_at`
surfaced as "last sold" (from `StockMovement`, `movement_type=SALE`) —
`null` if the item has never sold.

## Inventory Aging (spec section 32) — a documented approximation

`StockMovement` rows carry a signed quantity delta but **no per-unit
cost or lot identity** — there is no way to reconstruct which specific
units, purchased on which specific date, are still on the shelf via a
true FIFO replay (unlike Loyalty's own point-lot FIFO allocation in
Phase 20, which works because `LoyaltyPointTransaction` rows ARE
self-contained lots).

The age bucket used instead is: **days since the most recent
stock-INCREASING movement** (OPENING, RECEIPT, ADJUSTMENT_IN,
TRANSFER_IN, RETURN_IN) for that balance. This is an honest, documented
approximation — "how long has *some* of what's on hand been sitting
here since it last grew" — never a fabricated purchase date (spec's own
explicit warning). A balance with no increasing movement on record
(shouldn't normally happen, but possible after a data migration) is
bucketed as `"unknown"` rather than silently dropped or given a fake age.

## Inventory Turnover (spec section 30)

```text
Inventory Turnover = COGS (for the period) / Average Inventory Value
```

"Average Inventory Value" is the **current** inventory value — this
project keeps no periodic (opening/closing) history to compute a true
average, and the API response says so explicitly via its own `note`
field rather than silently approximating.

## Stock Movement Report (spec section 31)

A direct, paginated read of `StockMovement` — the same immutable ledger
Phase 08 built, never a second movement log. `quantity_in`/`quantity_out`
split the signed `quantity` column for display; `reference` combines
`reference_type:reference_id` (e.g. `goods_receipt:<uuid>`) exactly as
Phase 08 stores it.
