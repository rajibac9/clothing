# Settings Architecture (Phase 24)

## Core principle: configuration, never business logic (spec sections 97-98)

```text
Settings row  →  read by an existing module's own service  →  that
                  module's own existing business logic decides behavior
```

`apps.settings` never recomputes a total, a tax amount, or a stock
check — every field it owns is a piece of CONFIGURATION an earlier
phase's own code reads. Two live examples wired end-to-end this phase:

1. **Numbering prefix override** — `apps.settings.services.
   resolve_document_prefix` is consulted from `apps.purchasing.services.
   numbering.next_document_number` (Phase 10, extended additively —
   Development Rule 62). Sales/Purchasing/Expenses/Returns/Customers all
   call that ONE function already, so every document type picks up a
   tenant's own configured prefix automatically, with zero change to
   any of their own thin wrapper functions.
2. **Document rendering** — `apps.documents.document_generators.
   generate_invoice_pdf`/`generate_receipt_pdf` (Phase 23) accept an
   OPTIONAL `document_settings` parameter; `None` renders exactly as
   before Phase 24 existed.

`apps.inventory.models.InventorySettings.default_allow_negative_stock`
(Phase 08) is the THIRD, already-existing example (spec section 26) —
this phase does not touch it at all, only reuses it (see
INVENTORY_SETTINGS.md — deliberately not written as a separate doc
since there is nothing new to document there).

## Do not duplicate existing models (spec section 5)

Inspected before writing a single model:

| Spec concept | Already exists as | This phase's own contribution |
|---|---|---|
| Business identity | `Tenant` (Phase 02) + `BusinessProfile` (Phase 05) | `BusinessSettings` — ONLY the genuinely missing fields (contact/social/localization-format/multi-currency) |
| Negative stock | `InventorySettings` (Phase 08) | Nothing — reused as-is |
| Payment methods | `PaymentMethod` (Phase 14) | `POSSettings.default_payment_method` (a pointer, not a duplicate) |
| Document numbering | `DocumentSequence` (Phase 10) | `DocumentPrefix` (the STRING only — the counter is untouched) |
| Notification preferences | `apps.notifications` (Phase 22) | Nothing — out of scope for this phase entirely |
| Document templates | `apps.documents` (Phase 23) | `DocumentSettings` (toggles the EXISTING generator reads) |
| Tax rate engine | **Does not exist anywhere in this project** | `TaxSettings` — flags only, no rate field (see TAX_SETTINGS.md) |

## Ownership hierarchy (spec sections 6, 62-63)

```text
System default (a Python constant / model field default)
      ↓
Business setting (ONE row per business — Development Rule 53)
      ↓
Branch override (POS + Document settings ONLY — spec section 62's own
                 explicit example; every other scope is business-wide)
      ↓
User preference (UserPreference — UI-only, never a business decision)
```

`services.resolve_pos_settings`/`resolve_document_settings` are the ONE
place the business-then-branch hierarchy is ever resolved — never
re-implemented at a call site.

## Models (13 — see each model's own docstring for the full reasoning)

`Currency` (system catalog), `BusinessSettings`, `SalesSettings`,
`PurchaseSettings`, `POSSettings` (+branch), `TaxSettings`,
`DocumentSettings` (+branch), `EcommerceSettings`, `Store`,
`StoreAPICredential`, `DocumentPrefix`, `UserPreference`,
`SettingsChangeLog`.

## Adaptation from the spec's suggested file layout

`exceptions.py`/`permissions.py`/`filters.py` were not created — every
service raises `common.exceptions.exceptions.ApplicationError` (project
convention throughout), no endpoint needs a bespoke `BasePermission`
beyond `apps.roles.permissions.HasRBACPermission`, and no settings list
endpoint needs query-param filtering (each section is a single row, not
a list — the one real list, `/settings/ecommerce/stores/`, is small
enough that pagination/filtering was judged unnecessary this phase).
