# Sales Settings (Phase 24)

`GET/PATCH /api/v1/settings/sales/` — `SalesSettings`, one row per
business.

| Field | Notes |
|---|---|
| `default_customer_id` | Must belong to this tenant (Development Rule 12) |
| `require_customer` | Stored/validated; NOT enforced by `apps.sales` this phase (see below) |
| `require_salesperson` | Same |
| `allow_line_discount` / `allow_order_discount` | Same |
| `max_discount_percent` | 0-100, stored/validated only |
| `discount_approval_threshold_percent` | 0-100, stored/validated only |

## Not enforced this phase — documented, not silently half-built

Spec section 31's own "do not implement a complete workflow engine
unless already planned" applies here too: `apps.sales.services.
sales_order_lines.add_sales_order_line` has no discount cap or approval
step today (a plain `discount_amount` field, Phase 12's own design).
Wiring `max_discount_percent`/`discount_approval_threshold_percent` into
a REJECTING check would mean designing a new approval workflow for
Sales that doesn't exist yet — out of scope for a settings phase. These
fields are real, validated, and visible to a frontend that wants to
enforce them client-side or route to manager approval; server-side
enforcement is a natural, well-scoped follow-up for whichever future
phase builds Sales' own approval workflow.

## Negative-stock sale — NOT a field here

`InventorySettings.default_allow_negative_stock` (Phase 08) already
governs this globally, consulted at balance-creation time, and already
affects POS/Sales/Orders/Transfers/Returns/Adjustments consistently
(spec section 26) because every one of them shares the SAME
`InventoryBalance.allow_negative_stock` column. Duplicating it under
Sales Settings would create the "two competing settings for the same
behavior" spec sections 2/98 explicitly warn against.
