# POS Settings (Phase 24)

`GET/PATCH /api/v1/settings/pos/?branch=<public_id>` — `POSSettings`,
the FIRST of two scopes with a branch override (spec section 62's own
explicit example).

| Field | Notes |
|---|---|
| `default_warehouse_id` | Must belong to this business |
| `default_payment_method_id` | A system method (tenant `null`) or this tenant's own custom `PaymentMethod` (Phase 14) — never another tenant's |
| `auto_print_receipt` | default `True` |
| `ask_customer` | default `False` |
| `allow_hold_sale` / `allow_discount` / `allow_return` | default `True` |

## Business default vs branch override (spec sections 62-63)

```text
GET  /settings/pos/                    -> the business-wide default row
GET  /settings/pos/?branch=<id>        -> that branch's OWN row if one
                                           exists, else the same default
PATCH /settings/pos/?branch=<id>       -> creates/updates ONLY that
                                           branch's row — the default
                                           row is never touched
```

Enforced by two partial `UniqueConstraint`s (`branch IS NULL` = exactly
one default per business; `branch` set = exactly one per branch) — the
same shape `Role.code`/`PaymentMethod.code`'s own system-vs-tenant split
already established, applied here to business-vs-branch instead.

## Payment methods (spec sections 34-35)

No second payment-method system — `default_payment_method` POINTS at
`apps.payments.models.PaymentMethod` (Phase 14); which methods are
ENABLED at all is still that model's own `is_active` flag, untouched.

## Receipt content — see DOCUMENT_SETTINGS.md

Receipt header/footer/logo/tax display are `DocumentSettings`'s job
(Phase 23's own generator), not POS Settings' — POS Settings governs
POS BEHAVIOR (what a cashier can do), Document Settings governs
DOCUMENT APPEARANCE (what a generated receipt shows).
