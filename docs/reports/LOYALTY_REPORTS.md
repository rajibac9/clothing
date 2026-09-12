# Loyalty Reports (Phase 21)

Source: `apps/reports/selectors/loyalty.py`. Reads Phase 20's own
immutable `LoyaltyPointTransaction` ledger and the `LoyaltyAccount.
points_balance` projection it guarantees stays reconciled — never
independently recomputed here.

## Endpoints

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/reports/loyalty/` | `reports.loyalty.view` | Members, points earned/redeemed/expired, outstanding points, top 10 loyalty customers |
| GET | `/api/v1/reports/loyalty/tiers/` | `reports.loyalty.view` | Tier distribution |

`?program=` filters both to one `LoyaltyProgram`.

## Tier Distribution (spec section 60) — no hard-coded tier names

Grouped by whatever `LoyaltyTier` the tenant actually configured
(`current_tier__name`), including an explicit `"No Tier"` bucket for
accounts that haven't reached any tier's threshold yet. Nothing in this
report assumes Bronze/Silver/Gold/Platinum — a tenant could name their
tiers anything.

## Definitions

See `REPORT_DEFINITIONS.md`'s "Loyalty figures" section for the exact
Points Earned/Redeemed/Expired/Outstanding formulas.
