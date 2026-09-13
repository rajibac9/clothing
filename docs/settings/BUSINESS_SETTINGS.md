# Business Settings (Phase 24)

`GET/PATCH /api/v1/settings/business/` — a FACADE over three models
(never a fourth copy of identity data, spec section 9):

| Field | Lives on |
|---|---|
| `name`, `legal_name`, `email`, `phone`, `logo`, `country`, `currency`, `language`, `timezone` | `Tenant` (Phase 02) |
| `business_type`, `registration_number`, `tax_number`, `website`, `description`, address fields | `BusinessProfile` (Phase 05) |
| `display_name`, `support_email`, `alternate_phone`, `facebook_url`/`instagram_url`/`twitter_url`, `date_format`/`time_format`/`number_format`, `multi_currency_enabled`, `allowed_currencies` | `BusinessSettings` (new this phase) |

## Logo (spec section 10)

Still `Tenant.logo` — an external URL (Phase 02/05's own precedent,
unchanged). Embedding an UPLOADED logo through `apps.documents` (Phase
23) is real, available infrastructure (`ProductImage`'s own upload path
is the template to follow) but wiring it specifically for the business
logo was not done this phase — `Tenant.logo` stays a URL field exactly
as it already was.

## Base currency protection (spec section 70)

`services._validate_currency_change` blocks a currency change once the
tenant has ANY `SalesOrder`, `PurchaseOrder`, or `JournalEntry` —
requires `settings.setting.manage` (Owner-tier) even before that check,
so an ordinary manager can never attempt it. Verified live against a
real sale in this phase's own testing.

## Localization (spec sections 47-48)

`country`/`currency`/`language`/`timezone` were ALREADY on `Tenant`
since Phase 02 — every tenant has always had to configure its own,
never defaulted to Nepal. `date_format`/`time_format`/`number_format`
(new, `BusinessSettings`) are DISPLAY hints only — no backend
calculation anywhere in this project reads them; a frontend renders
dates/numbers accordingly.

## Multi-currency (spec section 18) — prepared, not implemented

`multi_currency_enabled` + `allowed_currencies` (M2M to `Currency`) are
real, stored, validated fields. No exchange-rate model, no rate-lookup
service, no multi-currency accounting logic exists anywhere in this
project — spec's own explicit "do not implement fake exchange rates".

## Validation (spec section 60)

`currency` must be an active `Currency.code`; every other field is
validated by its owning model's own `full_clean()` (e.g.
`COUNTRY_CODE_VALIDATOR`, `EmailField`, `URLField`) — nothing new was
invented here.
