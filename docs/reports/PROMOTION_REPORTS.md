# Promotion & Coupon Reports (Phase 21)

Source: `apps/reports/selectors/promotions.py`. Reads Phase 19's own
immutable `PromotionUsage` ledger exclusively — never recomputed from
`SalesOrder.discount_amount` directly, since a manual (non-promotion)
discount lives in that same field too (Phase 19's own "additive, never
overwriting" design — see that phase's README section).

## Endpoints

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/reports/promotions/` | `reports.promotions.view` | Per-promotion uses/discount given/sales generated/revenue/customers/ROI |
| GET | `/api/v1/reports/promotions/coupons/` | `reports.promotions.view` | Per-coupon uses/discount/sales/customers |

Only **non-reversed** `PromotionUsage` rows count (`is_reversed=False`)
— a usage reversed because its underlying sale was cancelled (Phase 19's
own reversal mechanism) is correctly excluded from "how well is this
promotion performing", matching how the promotion's own `usage_count`
field behaves.

## Promotion ROI (spec section 57)

```text
ROI = Revenue Generated / Discount Given
```

A plain, DOCUMENTED ratio. This is **not** a causal marketing-attribution
claim — this project records which sale a promotion attached to, not
what the customer would have spent without it. `None` when no discount
was given in the period (never a division-by-zero).

## Coupon Report (spec section 58)

Grouped by the coupon's own historical `coupon_code_snapshot` — the
value frozen onto `PromotionUsage` at the moment it was used, so a
report always shows the code as it was actually redeemed even if the
`CouponCode` row is edited or deactivated afterward.
