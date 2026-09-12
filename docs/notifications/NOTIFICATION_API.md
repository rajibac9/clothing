# Notification API (Phase 22)

All endpoints require `Authorization: Bearer <token>` and
`X-Tenant-ID: <tenant public_id>` (`HasTenantContext`, Phase 02).

## Notification Center

| Method | Path | Permission |
|---|---|---|
| GET | `/api/v1/notifications/` | self-scoped (own mailbox) |
| GET | `/api/v1/notifications/{id}/` | self-scoped |
| GET | `/api/v1/notifications/unread-count/` | self-scoped |
| POST | `/api/v1/notifications/{id}/read/` | self-scoped |
| POST | `/api/v1/notifications/read-all/` | self-scoped |
| POST | `/api/v1/notifications/{id}/dismiss/` | self-scoped |
| POST | `/api/v1/notifications/{id}/acknowledge/` | self-scoped |
| POST | `/api/v1/notifications/{id}/resolve/` | self-scoped |
| POST | `/api/v1/alerts/{id}/resolve/` | self-scoped (alias of the above) |
| POST | `/api/v1/alerts/{id}/acknowledge/` | self-scoped (alias) |

`{id}` is always the `Notification.public_id` (never the internal pk).
See `NOTIFICATION_PERMISSIONS.md` for why the mailbox itself needs no
RBAC permission.

### List filters (spec sections 35-36 — allowlisted, never a raw ORM lookup)

```http
GET /api/v1/notifications/?is_read=false
GET /api/v1/notifications/?status=active
GET /api/v1/notifications/?severity=critical
GET /api/v1/notifications/?type=low_stock
GET /api/v1/notifications/?entity_type=INVENTORY_BALANCE
GET /api/v1/notifications/?alerts_only=true
GET /api/v1/notifications/?date_from=2026-01-01&date_to=2026-01-31
```

Paginated via `common.pagination.pagination.StandardResultsSetPagination`
(25/page, `?page_size=` up to 100) — this project's standard shape,
never double-wrapped in the success envelope (spec section 36).

### Response shape (spec section 86)

```json
{
  "id": "b3f1...-uuid",
  "type": "low_stock",
  "title": "Low Stock",
  "message": "Widget (SKU WID-1) at Main is at or below its reorder level (3 available, reorder level 5).",
  "severity": "warning",
  "priority": "normal",
  "status": "active",
  "is_read": false,
  "read_at": null,
  "created_at": "2026-09-12T12:30:00Z",
  "expires_at": null,
  "entity": {"type": "INVENTORY_BALANCE", "id": "c4e2...-uuid"},
  "action": {"type": "VIEW_PRODUCT"},
  "metadata": {"product_name": "Widget", "sku": "WID-1", "...": "..."}
}
```

`entity`/`action` are `null` when not applicable — never an empty
object. `action.type` is a frontend ROUTING HINT only (spec section 70)
— never a raw URL; the frontend constructs its own route from
`entity.type`/`entity.id`, and normal authorization still applies when
it fetches that resource (a notification referencing something the
viewer has since lost access to still 404s at the resource itself).

## Preferences

| Method | Path |
|---|---|
| GET/PATCH | `/api/v1/notifications/preferences/` |
| PUT | `/api/v1/notifications/preferences/{notification_type}/` |

See `NOTIFICATION_PREFERENCES.md`.

## Alert Rule management (RBAC-gated — see `NOTIFICATION_PERMISSIONS.md`)

| Method | Path |
|---|---|
| GET/POST | `/api/v1/notifications/rules/` |
| GET/PATCH/DELETE | `/api/v1/notifications/rules/{id}/` |

See `ALERT_RULES.md`.

## Error handling (spec section 87)

Every error goes through this project's existing
`common.exceptions.handlers.custom_exception_handler` (Phase 01) — the
same `{"success": false, ...}` shape every other app's endpoints already
return. Nothing in this app introduces a new error format, and nothing
here ever surfaces a database error, stack trace, or provider credential
in a response body.

## Rate limiting (spec section 72)

This project has no blanket `DEFAULT_THROTTLE_CLASSES` — throttling is
opted into per-view on abuse-sensitive endpoints only (Phase 03's own
`register`/`login`/`password_reset` precedent). No notification endpoint
performs an external side effect a client directly controls the volume
of (bulk actions only ever touch the caller's OWN rows, bounded by their
own mailbox size), so none needed a bespoke throttle scope this phase —
consistent with how Phase 12-21's own ordinary CRUD/list endpoints were
each individually assessed and left unthrottled too.
