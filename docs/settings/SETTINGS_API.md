# Settings API (Phase 24)

All endpoints require `Authorization: Bearer <token>` and
`X-Tenant-ID: <tenant public_id>`. Every section is its OWN small
GET/PATCH pair (spec section 59 — never one giant response).

| Method | Path | Permission |
|---|---|---|
| GET/PATCH | `/api/v1/settings/business/` | `settings.setting.view` / `.update` (`.manage` additionally required when the PATCH body includes `currency`) |
| GET/PATCH | `/api/v1/settings/sales/` | `settings.setting.view` / `.update` |
| GET/PATCH | `/api/v1/settings/purchase/` | `settings.setting.view` / `.update` |
| GET/PATCH | `/api/v1/settings/pos/?branch=<id>` | `settings.setting.view` / `.update` |
| GET/PATCH | `/api/v1/settings/tax/` | `settings.setting.view` / `.update` |
| GET/PATCH | `/api/v1/settings/documents/?branch=<id>` | `settings.setting.view` / `.update` |
| GET/PATCH | `/api/v1/settings/ecommerce/` | `settings.setting.view` / `.update` |
| GET/POST | `/api/v1/settings/ecommerce/stores/` | `settings.store.view` / `.create` |
| GET/PATCH/DELETE | `/api/v1/settings/ecommerce/stores/{id}/` | `settings.store.view` / `.update` / `.delete` |
| GET/POST | `/api/v1/settings/ecommerce/stores/{id}/credentials/` | `settings.store_credential.view` / `.create` |
| POST | `/api/v1/settings/ecommerce/stores/{id}/credentials/{cid}/revoke/` | `settings.store_credential.manage` |
| GET/PATCH | `/api/v1/settings/numbering/` | `settings.setting.manage` (both GET and PATCH) |
| GET | `/api/v1/settings/currencies/` | `settings.setting.view` |
| GET | `/api/v1/settings/onboarding/` | `settings.setting.view` |
| GET/PATCH | `/api/v1/settings/preferences/` | self-scoped — `IsAuthenticated` + `HasTenantContext` only |

## Onboarding (spec sections 65-67)

```json
{
  "items": {
    "business_information": {"required": true, "complete": true},
    "currency": {"required": true, "complete": true},
    "tax": {"required": false, "complete": false},
    "branch": {"required": true, "complete": true},
    "warehouse": {"required": true, "complete": true},
    "payment_method": {"required": true, "complete": true},
    "pos": {"required": false, "complete": false},
    "invoice_settings": {"required": false, "complete": false}
  },
  "setup_complete": true
}
```

DERIVED, never a stored flag that could drift (Development Rule 61) —
every item is a cheap `.exists()`/field check against a model an
earlier phase already owns.

## Response shape

Every PATCH returns the section's own updated row (its normal GET
shape) — never the internal storage-path/secret-shaped fields (spec
section 87). FK fields render as `<field>_id` (a `public_id`), matching
this project's established convention throughout (`apps.expenses`,
`apps.documents`, ...).

## Error handling (spec section 87)

Standard project envelope
(`common.exceptions.handlers.custom_exception_handler`) — never a
filesystem path, database error, or stack trace.
