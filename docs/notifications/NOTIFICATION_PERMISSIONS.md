# Notification Permissions (Phase 22)

## Catalog

```text
notifications.notification.view      (reserved — see below)
notifications.notification.manage    (audience for CRITICAL alerts)
notifications.rule.view / .create / .update / .delete
```

`notification.view`/`.manage` were seeded as PLACEHOLDERS back in Phase
04, before any notification module existed — kept exactly as-is
(Development Rule 18: a seeded code is never renamed or removed).
`rule` is a NEW resource this phase adds under the same `notifications`
module, for `AlertRule` CRUD.

- **`notifications.notification.view`** — reserved, unused by any
  endpoint this phase builds. A future tenant-wide "all notifications
  across the business" admin view would check this; nothing needs it
  yet because an individual's own mailbox needs no permission at all
  (see below).
- **`notifications.notification.manage`** — the audience for CRITICAL
  alert types (`ACCOUNTING_INTEGRITY_ALERT` foremost). Granted to
  ACCOUNTANT; STORE_OWNER already has it via the blanket
  `NON_PLATFORM_MODULES` grant.
- **`notifications.rule.*`** — AlertRule management. STORE_MANAGER gets
  `view/create/update` (not `.delete` — a destructive action on shared
  configuration stays Owner-tier, this project's established boundary
  for that class of action). INVENTORY_MANAGER/SALES_MANAGER/ACCOUNTANT
  get `.view` only, scoped to their own domain's relevance. CASHIER gets
  none.

## Self-scoped mailbox endpoints need NO extra permission

`GET/POST /api/v1/notifications/...` (list, unread-count, read,
read-all, dismiss, acknowledge) and `/api/v1/notifications/preferences/`
require only `IsAuthenticated` + `HasTenantContext` — no RBAC permission
code. This is a deliberate design choice, not an oversight:

A notification's very existence already IS its own authorization — it
was created because THIS recipient, in THIS tenant, qualified for it at
dispatch time (`emit_event` only ever creates a row for a user who
actually held the relevant permission, or was explicitly named as a
self-notification target). Requiring a FURTHER RBAC permission just to
read your own mailbox would be backwards. This mirrors
`apps.accounts`'s own password-change endpoint (`IsAuthenticated` only,
no granular permission) — the established precedent for "acting on your
own record" in this project.

Every mailbox queryset is additionally filtered to `recipient=
request.user` (never just `tenant=request.tenant`) — Development Rule
12's tenant-isolation discipline, doubled for per-user ownership.

## Role matrix (summary — see `seed_rbac.py` for the authoritative list)

| Role | Gets |
|---|---|
| STORE_OWNER | everything (blanket `NON_PLATFORM_MODULES` grant, unchanged since Phase 04) |
| STORE_MANAGER | `notifications.rule.view/create/update` |
| INVENTORY_MANAGER | `notifications.rule.view` |
| SALES_MANAGER | `notifications.rule.view` |
| ACCOUNTANT | `notifications.notification.manage`, `notifications.rule.view` |
| CASHIER | none beyond the self-scoped mailbox every authenticated member gets |

## Tenant isolation (spec section 92, Development Rule 12)

Every `Notification` carries a direct `tenant` FK (like
`PaymentTransaction`/`StockMovement` — a high-volume, directly-queried
ledger). Every queryset in this app filters by `tenant=request.tenant`
in addition to `recipient=request.user`; a well-formed `public_id`
belonging to another tenant (or another user in the SAME tenant) 404s,
never leaks a row. See `apps/notifications/tests/test_tenant_isolation.py`
for the malicious-payload tests this claim is backed by.
