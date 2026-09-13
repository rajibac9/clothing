# Localization Settings (Phase 24)

## Tenant-wide (spec sections 47-48) — reused, not duplicated

`Tenant.country`/`.currency`/`.language`/`.timezone` (Phase 02) were
NEVER Nepal-only defaults — every tenant has always configured its own.
`date_format`/`time_format`/`number_format` (new, `BusinessSettings`)
are the only genuinely new tenant-wide localization fields; see
BUSINESS_SETTINGS.md.

`Tenant.timezone` remains the ONE source of truth every business-date
calculation in this project already uses (`apps.reports.dates`,
`apps.notifications.tasks._is_quiet_now`, ...) — untouched.

## Per-user override (spec section 49) — `UserPreference`

```http
GET/PATCH /api/v1/settings/preferences/
```

`language`/`timezone` on `UserPreference` are a PERSONAL override —
blank means "inherit the tenant's own value"
(`services.resolve_user_locale`). A user's own preference NEVER writes
to `Tenant`/`BusinessSettings` — verified by test that changing one
user's theme/language in one tenant has zero effect on the tenant
itself or on that same user's OWN preference row in a DIFFERENT tenant
they also belong to.

## Number/date format — display hints only

No calculation anywhere in this backend reads `date_format`/
`time_format`/`number_format` — a frontend renders accordingly. This
mirrors Phase 22's own "multi-language foundation" precedent: the field
exists and is wired for input/output, the actual RENDERING logic is a
frontend/future-phase concern.
