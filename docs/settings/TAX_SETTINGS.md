# Tax Settings (Phase 24)

`GET/PATCH /api/v1/settings/tax/` — `TaxSettings`, one row per business.

| Field | Default | Notes |
|---|---|---|
| `tax_enabled` | `False` | Audited (`SettingsChangeLog`, scope `"tax"`) |
| `prices_include_tax` | `False` | Display convention ONLY (spec section 20) — verified by test that toggling it never changes a single stored `SalesOrder.subtotal`/`tax_amount`/`total_amount` |
| `tax_display_mode` | `separate_on_invoice` | `before_price` / `included` / `separate_on_invoice` |

## Why there is no "Default Tax" / tax-rate field (spec sections 19, 21)

Inspected before writing this model: this project has **no tax-rate
engine anywhere**. `SalesOrderLine.tax_amount`/`PurchaseOrderLine.
tax_amount` (Phase 10/12) are plain, manually-set `Decimal` fields with
no rate-lookup behind them, and Phase 21's own tax report already found
and documented this exact gap ("no tax-rate engine exists" → reported
`unavailable` rather than approximated).

Spec section 19's "Default Tax" and section 21's "connection to
existing tax records" both assume a rate engine that doesn't exist.
Building one INSIDE Settings would violate spec section 19's own "do
not duplicate the actual tax calculation logic" (there would be nothing
real for a rate to plug into) and section 98's "do not turn Settings
into where business logic lives" — a rate nobody's Sales/Purchase/POS
code ever reads would be a stored value with no real effect, exactly
the kind of half-built feature this project's own precedent (Phase
21/23's own "honestly unavailable, never approximated" reports) argues
against.

`tax_registration_number` is **not** a field here either —
`BusinessProfile.tax_number` (Phase 05) already exists; Settings
exposes it through the Business Settings facade instead (see
BUSINESS_SETTINGS.md), never a second copy.

## Future work

Once a real tax-rate/tax-rule engine exists (a genuinely new phase's
own scope — rates, jurisdictions, product-tax-class mapping), `TaxSettings`
gains a `default_tax` FK to it with zero disruption to the fields
already here.
