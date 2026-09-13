# Settings Security (Phase 24)

## RBAC catalog

```text
settings.setting.view / .update / .manage
settings.store.view / .create / .update / .delete
settings.store_credential.view / .create / .manage
```

`setting.view`/`.update` were seeded as PLACEHOLDERS back in Phase 04,
before any settings module existed — kept exactly as-is (Development
Rule 18). `.manage` is new: base-currency changes, numbering-prefix
changes — the handful of fields spec section 70 explicitly flags as
needing extra protection.

| Role | Gets |
|---|---|
| STORE_OWNER | everything (blanket `NON_PLATFORM_MODULES` grant, unchanged since Phase 04) |
| STORE_MANAGER | `.view`/`.update` on settings; `.view/.create/.update` on stores (not `.delete`) |
| ACCOUNTANT | `.view`/`.update` on settings (financial-adjacent: tax, purchase thresholds) |
| CASHIER / INVENTORY_MANAGER / SALES_MANAGER / EMPLOYEE | none — a cashier's OWN POS session resolves `POSSettings` server-side without ever calling the Settings API directly; spec section 8's own "Employee → normally no business settings access" |

Nobody but STORE_OWNER holds `.manage` or `settings.store_credential.*`
by default.

## Never mass assignment (spec section 74)

Every write goes through an explicit-allowlist `Serializer` (never a
`ModelSerializer` with `fields = "__all__"`) — an unrecognized key is
silently dropped by DRF before `services.py` ever sees it (verified by
test: `{"totally_made_up_field": "x"}` has zero effect and returns 200,
never touching any column).

## Cross-tenant reference validation (spec sections 60-61, Development Rule 12)

Every FK a client supplies (`default_customer_id`, `default_supplier_id`,
`default_warehouse_id`, `default_payment_method_id`, `branch` query
param) is resolved tenant/business-scoped in `views.py` BEFORE
`services.py` ever receives a real object — a well-formed id belonging
to another tenant is a 404, never a 403 (which would confirm existence)
and never a silent cross-tenant write. Verified for every referenced
model this phase touches (`tests/test_tenant_isolation.py`).

## Financial-setting protection (spec section 70)

Base currency (`Tenant.currency`) is blocked once the tenant has ANY
`SalesOrder`/`PurchaseOrder`/`JournalEntry` — `services.
_validate_currency_change`, gated additionally behind `.manage`.
Numbering-prefix changes are SAFE by construction (the counter is keyed
by `document_type`, never by the prefix string — see NUMBERING's own
reasoning in `SETTINGS_ARCHITECTURE.md`) but still gated behind
`.manage` and logged, since a wrong prefix is still an operational
mistake worth protecting against and auditing.

## Secrets (spec sections 57, 75)

`StoreAPICredential.secret_hash` (SHA-256) is the ONLY thing ever
persisted — the raw secret exists in memory for exactly one response.
No credential serializer ever includes `secret_hash` in its output
fields (verified by test that `GET`/list responses never contain
anything secret-shaped). Never logged — `services.create_store_credential`'s
own `logger.info` call logs `key_id` only.

## Audit (spec sections 68-69)

`SettingsChangeLog` — a REAL, queryable row (not just a log line) for
the scopes spec section 69 names explicitly: `tax`, `currency`,
`numbering`, `inventory` (reserved, not yet populated — no inventory
field is writable through this app yet), `payment` (reserved,
same). Never for `UserPreference` (spec section 69's own "do not make
every trivial UI preference auditable").
