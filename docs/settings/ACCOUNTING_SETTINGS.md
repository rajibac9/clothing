# Accounting Settings (Phase 24)

No new model — deliberately. Inspection (spec section 96, step 11)
confirmed Phase 17's own `apps.accounting` already owns every
accounting-configuration concept the spec's suggested scope list names:

| Spec concept | Already owned by |
|---|---|
| Chart of Accounts | `apps.accounting.models.Account` |
| Fiscal year / periods | `FiscalYear`, `AccountingPeriod` |
| Account mappings (cash/bank/AR/AP/COGS/...) | `AccountMappingType`, `set_account_mapping` |
| Accounting method | Implicit in the posting engine itself — never a togglable setting anywhere in this project |

Building a parallel `AccountingSettings` model that merely pointed back
at these would be exactly the "Settings owns a duplicate of a module's
own configuration" spec sections 97-98 warn against. The ONE
accounting-adjacent thing this phase DOES add — protecting a tenant's
own base **currency** once real accounting entries exist — lives in
`BusinessSettings`/`services._validate_currency_change` (see
BUSINESS_SETTINGS.md), because currency is a `Tenant` field, not an
Accounting one.
