# Notification Architecture (Phase 22)

## Flow

```text
ERP MODULE (Sales/Inventory/Purchasing/Expenses/Returns/Payments/Accounts)
    |
    | post_save signal (apps/notifications/signals.py) — additive only,
    | never edits the emitting app's own files
    v
NotificationEvent (apps/notifications/events.py)
    |
    v
emit_event() (apps/notifications/services.py)
    |-- rules.resolve_effective_rule()   tenant AlertRule, else DEFAULT_ALERT_RULES
    |-- rules.evaluate_condition()       threshold check (never arbitrary code)
    |-- rules.is_in_cooldown()           optional per-rule cooldown
    |-- resolvers.recipients_for_permission()   RBAC — apps.roles.engine.users_with_permission
    |-- services.render_notification()   {{variable}} templates
    |-- services.create_notification()   ONE insert point, idempotent
    v
Notification row(s), one per recipient
    |
    |-- IN_APP: the row itself is the delivery (channels/in_app.py)
    +-- EMAIL:  NotificationDelivery row + transaction.on_commit -> tasks.deliver_email
                (channels/email.py, retried by manage.py retry_notification_deliveries)
```

## Why this app has no models it computes business figures from

Exactly like `apps.reports` (Phase 21), `apps.notifications` never
recalculates a sale total, a stock level, or an accounting balance — it
only reads what another phase's own model/service already computed
(`InventoryBalance.is_low_stock`, `balance_sheet()["is_balanced"]`,
`SalesOrder.total_amount`, ...) and decides whether/who to tell.

## Why signals, not code inside Sales/Inventory/Purchasing/...

Spec section 3's own example is the reason: a `create_sale()` function
stuffed with `send_email()`/`send_sms()`/`send_push()` calls turns every
future channel into a change to core business logic. Every hook in
`signals.py` is a `post_save` receiver keyed by a STRING model label
(`sender="inventory.InventoryBalance"`), the exact pattern
`apps.loyalty.signals`/`apps.promotions.signals` already established in
Phases 19-20 — zero edits to Sales/Inventory/Purchasing/Expenses/
Returns/Payments/Accounts' own files.

## Transition detection without editing the observed app

Most hooks check `"status" in (update_fields or ())` before comparing
`instance.status` to a target value — every service function this phase
observes already calls `.save(update_fields=[...,"status",...])` on its
own status transitions (confirmed by inspection before writing any
signal), so a status check alone would risk re-firing on an unrelated
save. This is a general technique: any later phase can detect "did field
X just change to value Y" from a `post_save` signal alone, with no
change to the observed model, as long as the observed app's own save
calls are already field-scoped this way.

## Notification vs Alert

One model, `Notification` — never two. Whether a row is "alert-shaped"
is derived from `constants.ALERT_TYPES` (a `notification_type` set),
never a stored boolean (Development Rule 60's precedent). Both share
`status` (ACTIVE/ACKNOWLEDGED/RESOLVED/DISMISSED/EXPIRED) and
`is_read`/`read_at` — a plain notification just never leaves ACTIVE
except via DISMISSED.

## "My inbox is mine" — per-recipient rows, per-recipient actions

`emit_event` fans out ONE `Notification` row per qualifying recipient.
Manual actions (read/dismiss/acknowledge/resolve) only ever touch the
CALLER's own row. Only an AUTOMATIC resolution (the underlying condition
clearing — e.g. stock replenished) closes every recipient's copy at
once, via `services.resolve_by_dedup_key` matching on `dedup_key` across
the whole tenant. This is a deliberate, documented choice: a shared
"one alert record, N viewers" model would need a new join table for
per-viewer read/dismiss state with no compensating benefit for a system
that already fans out real per-recipient rows.

## Dedup key vs source event id — two different idempotency shapes

- `dedup_key` + a PARTIAL unique index (`status='active'` only) is for a
  CONTINUOUS CONDITION this app can also affirmatively resolve
  (LOW_STOCK/OUT_OF_STOCK, *_APPROVAL_REQUIRED, HIGH_VALUE_RETURN).
  Re-triggering while one is already ACTIVE is a no-op; resolving it
  (manually or automatically) lets a NEW one be created later.
- `source_event_id` + an UNCONDITIONAL unique index is for a ONE-SHOT
  EVENT (a specific sale being cancelled, a specific payment failing) or
  a RECURRING-BUT-THROTTLED reminder that embeds its own time bucket
  (`PROMOTION_ENDING_SOON`/`COUPON_NEAR_LIMIT`/`SECURITY_ALERT` for
  failed logins all embed a day, so the same day's sweep never
  double-fires, but tomorrow's sweep can fire again).

Using `dedup_key` for a recurring-but-throttled reminder would have been
a bug: nothing would ever resolve that row, so only the FIRST occurrence
would ever notify anyone, forever. See `periodic_checks.py`'s own module
docstring.

## Why the business owner sees almost everything by default

`STORE_OWNER` holds every non-platform permission (Phase 04's own
`NON_PLATFORM_MODULES` grant), and `resolvers.recipients_for_permission`
is the ONLY sanctioned way this app picks recipients — RBAC permission
membership, never a role-name exclusion list. So the owner is a
legitimate recipient of nearly every notification type by construction.
This is a deliberate trade-off, not a bug: spec section 54 ("do not spam
owners with every routine event") is satisfied by giving every user,
including the owner, `NotificationTypePreference` — an owner who finds
`LOW_STOCK` noise unsubscribes from it themselves, rather than this app
hard-coding "never notify an owner of X", which would itself be a
role-name special case this project's RBAC discipline forbids.

## No Celery — plain functions + management commands (cron)

No task queue exists anywhere in this project (`requirements/`,
`config/settings/`). Introducing one for this phase alone would be "a
competing task queue" (spec section 40's own warning). Instead,
`tasks.py` holds plain, directly-callable functions — the exact
precedent `apps.loyalty.services.expiration.expire_points_for_tenant`
already established in Phase 20 (a function called both by a management
command today and available to a future real queue unchanged):

| Command | Purpose | Suggested cron |
|---|---|---|
| `retry_notification_deliveries` | Retry PENDING/FAILED email sends | every 5 min |
| `run_periodic_alert_checks` | Promotions ending soon, coupons near limit, accounting integrity | hourly |
| `send_notification_digests --kind daily` | Opt-in daily digest | once/day |
| `send_notification_digests --kind weekly` | Opt-in weekly digest | once/week |
| `cleanup_notifications` | Retention enforcement | once/day |

## Transaction safety (spec section 80)

The actual email send is scheduled via `transaction.on_commit` inside
`emit_event` — it never runs until the CALLER's own transaction (e.g. a
sale confirmation) has actually committed, and any failure inside it is
caught (`tasks.deliver_email`'s own `try/except`) and recorded as a
`NotificationDelivery` row, never raised back into the business
transaction that triggered it. See `NOTIFICATION_CHANNELS.md`.

## Adaptation from the spec's suggested file layout

The spec's flat `models.py` became a `models/` package (`notification.py`,
`rule.py`, `preference.py`, `delivery.py`, `template.py`) — this
project's own established convention for any app with more than one
model (Loyalty, Promotions, Purchasing, ...), never a flat file once a
second model exists. `permissions.py` was not created: no notification
endpoint needs a bespoke `BasePermission` subclass — the mailbox
endpoints are self-scoped (`IsAuthenticated` + `HasTenantContext` only)
and the configuration endpoints reuse `apps.roles.permissions.
HasRBACPermission` exactly like every other phase's own views. `filters.py`
holds a plain allowlisted-query-param function rather than a
`django-filter` `FilterSet` — this project has never depended on
`django-filter` in 21 prior phases (see `apps.loyalty`/`apps.reports`'
own manual `request.query_params` handling), so this phase doesn't
introduce that dependency either.
