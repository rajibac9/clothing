# Alert Rules (Phase 22)

`apps/notifications/models/rule.py::AlertRule` — a tenant's own override
of one event type's severity/priority/channels/audience/threshold/
cooldown (spec sections 29-31, 82-84).

## One rule per (business, event_type)

A deliberate simplification (documented, mirroring Loyalty's own "one
active default program per business" precedent from Phase 20): no
multi-tier thresholds for the same event type in this phase. A tenant
configures the single threshold that matters to them.

## No row required — `DEFAULT_ALERT_RULES` is the fallback

`rules.resolve_effective_rule(tenant=, event_type=)` looks for an active
`AlertRule` first; if none exists, it falls back to the built-in default
in `constants.DEFAULT_ALERT_RULES` — the same "row optional, code
supplies the default" pattern `InventorySettings` already established in
Phase 08. An explicit, INACTIVE `AlertRule` means "this tenant turned
this alert off" and is NOT the same as "no row exists" — it disables the
alert entirely rather than falling through to the default.

## Fields — relational where it matters (spec section 30)

| Field | Type | Notes |
|---|---|---|
| `event_type` | `NotificationType` choice | Which event this rule governs. |
| `severity` / `priority` | choices | Independent axes — see `NOTIFICATION_TYPES.md`. |
| `threshold_value` / `comparison` | `Decimal` / `RuleComparison` choice | Only meaningful for threshold-driven types (`LARGE_SALE`, `LARGE_DISCOUNT`, `HIGH_VALUE_RETURN`, `PROMOTION_ENDING_SOON`, `COUPON_NEAR_LIMIT`). Blank for condition-driven types (`LOW_STOCK` already has `InventoryBalance.reorder_level`). |
| `recipient_permission_code` | `CharField` | A REAL `apps.roles.models.Permission.code`, validated against the live catalog in `clean()` — never a role name. |
| `channels` | `JSONField` (list) | The only JSON field — a short, fixed-shape list of `DeliveryChannel` values with no internal structure worth its own columns. |
| `cooldown_minutes` | `PositiveIntegerField` | Throttles a recurring condition (spec section 65). |

## No arbitrary conditions (spec section 83)

`comparison` is a `RuleComparison` choice (`gte`/`gt`/`lte`/`lt`/`eq`) —
`rules.evaluate_condition()` is the ONLY code that ever interprets it,
against a single pre-computed `Decimal` the caller already derived from
real domain data. There is no field anywhere on this model, and no code
path anywhere in this app, that evaluates a client- or tenant-supplied
Python/SQL expression.

## Validation (`AlertRule.clean()`)

1. `recipient_permission_code` must exist in `Permission.objects` — an
   unknown code is rejected outright.
2. `channels` must be non-empty, every value a real `DeliveryChannel`,
   and every value in `constants.IMPLEMENTED_CHANNELS` (`IN_APP`/`EMAIL`
   only this phase — see `NOTIFICATION_CHANNELS.md`). Naming `PUSH`/
   `SMS`/`WHATSAPP` is rejected with a clear message, never silently
   dropped (spec sections 45-46).

## Management API

```http
GET/POST         /api/v1/notifications/rules/
GET/PATCH/DELETE /api/v1/notifications/rules/{id}/
```

RBAC (`notifications.rule.view/create/update/delete`) — see
`NOTIFICATION_PERMISSIONS.md`. `create`/`update` go through
`rules.create_alert_rule`/`update_alert_rule`, which call `full_clean()`
before saving — the API can never bypass the validation above.
