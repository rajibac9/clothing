# 0005: Blueprint items we do not copy

- Status: Accepted
- Date: 2026-12-20
- Deciders: founder (master prompt §10)

## Context
`nepal_apparel_os_100m_master_blueprint (1).md` is used for market facts and
intent only. Some of its frontend code and topology conflict with the law or
with the real backend.

## Decision
Do not copy:

| Blueprint item | Instead |
|---|---|
| `--accent-luxury` champagne gold, `#d4ff00` neon | Four tokens only |
| `backdrop-blur` / glassmorphic drawers | Flat `--veil` via `color-mix` |
| 4-column identical garment grid | Layout vocabulary (DESIGN_SYSTEM.md §3) |
| `mat.color.lerp(tint, 1)` on garment materials | Real variant photos or approved colourway textures |
| Loading text inside the canvas (`<Html>`) | Loading UI is DOM |
| TypeScript files | JavaScript + JSDoc |
| "Buy This Look" and similar | Editorial voice, banned-copy gate |
| DB-per-tenant + PgBouncer topology | Shared-DB row-level tenancy (`TenantOwnedModel`) as in the real backend |
| Salted plain SHA-256 phone hashes | HMAC-SHA256 with a secret pepper (backend hand-off) |
| Courier cutoff `in_valley and hour < 10 or (...)` | `in_valley and (hour < 10 or (hour == 10 and minute <= 30))` (backend hand-off) |
| Prices that may be VAT-exclusive | NPR, tax-inclusive, `INCL. VAT`; never charge VAT twice (`vat_amount_additive`) |

## Consequences
Reviewers reject PRs that reintroduce any row above. The forbid and
banned-copy gates catch most of them automatically.
