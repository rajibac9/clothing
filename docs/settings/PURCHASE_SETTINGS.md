# Purchase Settings (Phase 24)

`GET/PATCH /api/v1/settings/purchase/` — `PurchaseSettings`, one row
per business.

| Field | Notes |
|---|---|
| `default_supplier_id` | Must belong to this tenant |
| `default_warehouse_id` | Must belong to this business |
| `require_purchase_approval` | Stored/validated only — see SALES_SETTINGS.md's identical reasoning; `apps.purchasing`'s own `SUBMITTED -> APPROVED` transition (Phase 10) already exists and is unconditional today, not threshold-gated |
| `approval_threshold_amount` | Stored/validated only, no enforcement |
| `allow_purchase_without_supplier` | Stored/validated only — `apps.purchasing.services.create_purchase_order` requires a `Supplier` today (Phase 10's own design); flipping this flag currently has no wired effect, documented as future work rather than editing Phase 10's own required-field validation |

## Inventory Settings — a note on inspection, not a new document

`docs/settings/INVENTORY_SETTINGS.md` was deliberately NOT created:
inspection confirmed `apps.inventory.models.InventorySettings` (Phase
08) already fully covers spec sections 25-29's negative-stock concept,
and no other inventory-adjacent field (low-stock threshold, stock
valuation method) has a real engine to configure yet — see
`SETTINGS_ARCHITECTURE.md`'s own comparison table for the full
reasoning per concept.
