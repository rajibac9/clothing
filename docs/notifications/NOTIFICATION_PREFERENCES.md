# Notification Preferences (Phase 22)

Two models, not one wide row (spec sections 32-33, 56, 59-60) — they
answer genuinely different questions:

## `NotificationTypePreference` — per-type channel toggles

One row per `(tenant, user, notification_type)` the user has ever
customized. A type with NO row uses whatever channels its effective
`AlertRule` (or the built-in default) already names — the common case
("I never touched my settings") needs zero rows.

```json
{"notification_type": "low_stock", "in_app_enabled": true, "email_enabled": true, "push_enabled": false}
```

`PUT /api/v1/notifications/preferences/{notification_type}/` upserts one.

## `NotificationSettings` — one row per (tenant, user)

Quiet hours, digest opt-in, language:

```json
{
  "language": "en",
  "quiet_hours_enabled": true, "quiet_hours_start": "22:00", "quiet_hours_end": "07:00",
  "daily_digest_enabled": false, "weekly_digest_enabled": true
}
```

Lazily created on first read (`services.get_or_create_settings`), never
via a signal — the same "row optional" precedent every other
per-tenant/per-user settings row in this project follows.

`GET/PATCH /api/v1/notifications/preferences/` — GET returns
`{"settings": {...}, "type_preferences": [...]}`; PATCH only ever
touches the `settings` half.

## Critical types cannot be silenced in-app (spec section 33)

`services.get_effective_channels` unconditionally adds `IN_APP` back
into the resolved channel set whenever `notification_type in
constants.CRITICAL_TYPES` (`SECURITY_ALERT`, `ACCOUNTING_INTEGRITY_ALERT`,
`SYSTEM_ERROR`) — even if a `NotificationTypePreference` row explicitly
set `in_app_enabled=False` for one of them. A user CAN still turn EMAIL
off for a critical type; only the in-app copy is mandatory. This is
enforced at DISPATCH time, not at save time — the preference API never
rejects saving `in_app_enabled=False` for a critical type; it simply has
no effect on that one channel.

## Quiet hours (spec section 56)

`NotificationSettings.in_quiet_hours(local_time)` handles a window that
wraps past midnight (e.g. `22:00 -> 07:00`). Evaluated in the recipient
TENANT's own timezone (`tasks._is_quiet_now`, `zoneinfo`), never the
server's. A CRITICAL type or URGENT priority always bypasses it — quiet
hours only ever defer a non-critical EMAIL send (in-app is unaffected
either way, since it's just a database row).

## Digests (spec section 57)

Opt-in per user (`daily_digest_enabled`/`weekly_digest_enabled`).
Content is built ENTIRELY from `apps.reports.selectors.dashboard.
business_dashboard()` (Development Rule 66/67's continuation — this app
never recomputes a sales/inventory figure itself). A recipient must ALSO
hold `reports.dashboard.view` — opting in to a digest of figures you
aren't authorized to see does nothing.

## Multi-language foundation (spec section 59)

`NotificationSettings.language` (default `"en"`) selects which
`NotificationTemplate` override (if any) `services.render_notification`
looks up; falling back through business-specific English, then the
built-in `default_templates.py` English text. No second language's
wording ships with this phase — the FIELD and the LOOKUP ORDER are the
foundation; translating the built-in default strings is a future,
purely additive phase.
