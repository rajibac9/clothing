# Notification Type Catalog (Phase 22)

`apps/notifications/choices.py::NotificationType`. Every value is a
permanent, seeded catalog entry (Development Rule 18 — never renamed or
removed) whether or not this phase wires a live event for it yet.

**LIVE** = a real signal (`signals.py`) or periodic check
(`periodic_checks.py`) creates this notification today.
**CATALOG-ONLY** = the type exists (a future phase can start emitting it
with zero migration) but nothing in Phase 22 emits it, for the specific,
data-driven reason given.

| Type | Status | Trigger / reason |
|---|---|---|
| `SALE_CREATED` | catalog-only | Fires on every draft order — not a meaningful signal on its own (a sale is only real once confirmed). |
| `SALE_COMPLETED` | catalog-only | Would fire on EVERY POS sale — exactly the "do not spam with every routine event" spec section 54 warns against. `LARGE_SALE` is the meaningful subset. |
| `SALE_CANCELLED` | **LIVE** | `sales.SalesOrder` -> `cancelled`. |
| `LARGE_SALE` | **LIVE** | `sales.SalesOrder` -> `confirmed`, `total_amount` >= threshold (default 100,000). |
| `LARGE_DISCOUNT` | **LIVE** | `sales.SalesOrder` -> `confirmed`, discount % of subtotal >= threshold (default 20%). |
| `PAYMENT_RECEIVED` | catalog-only | Would fire on every successful payment — same "routine event" reasoning as `SALE_COMPLETED`. |
| `PAYMENT_FAILED` | **LIVE** | `payments.PaymentTransaction` -> `failed`. |
| `PAYMENT_REFUNDED` | **LIVE** | `payments.PaymentTransaction` (REFUND) -> `success`. |
| `PURCHASE_CREATED` | catalog-only | A DRAFT PO isn't yet a commitment worth notifying anyone about. |
| `PURCHASE_APPROVAL_REQUIRED` | **LIVE** | `purchasing.PurchaseOrder` -> `submitted`. |
| `PURCHASE_RECEIVED` | **LIVE** | `purchasing.GoodsReceipt` -> `posted`. |
| `PURCHASE_CANCELLED` | **LIVE** | `purchasing.PurchaseOrder` -> `cancelled`. |
| `LOW_STOCK` | **LIVE** | `inventory.InventoryBalance.on_hand_quantity` changes, `available_quantity <= reorder_level` (`InventoryBalance.is_low_stock`, spec section 10 — never a hard-coded threshold). |
| `OUT_OF_STOCK` | **LIVE** | Same hook, `available_quantity <= 0`. |
| `OVERSTOCK` | catalog-only | No "maximum stock level" field exists anywhere on `InventoryBalance`/`InventorySettings` in this ERP — nothing to compare against. |
| `CUSTOMER_CREATED` | catalog-only | Not in the spec's own priority list (section 85); low signal value, high volume. |
| `CUSTOMER_PAYMENT_DUE` / `_OVERDUE` | catalog-only | No due-date/credit-terms field exists on `Customer`/`SalesOrder`/`Payment` anywhere in this ERP — Phase 21's own AR-aging report already found and reported this exact gap. |
| `SUPPLIER_PAYMENT_DUE` / `_OVERDUE` | catalog-only | Same gap on the AP side — no due-date field on `PurchaseOrder`/`Expense`. |
| `INVOICE_DUE` / `_OVERDUE` | catalog-only | No invoice model exists anywhere in this ERP (Phase 21's own finding, repeated here rather than re-litigated). |
| `RETURN_CREATED` | catalog-only | A DRAFT return isn't yet a decision point; `RETURN_APPROVAL_REQUIRED` is. |
| `RETURN_APPROVAL_REQUIRED` | **LIVE** | `returns.SalesReturn` -> `requested`. |
| `HIGH_VALUE_RETURN` | **LIVE** | Same hook, `total_refund_amount` >= threshold (default 20,000). |
| `REFUND_COMPLETED` | **LIVE** | `returns.SalesReturn` -> `completed`. |
| `EXPENSE_CREATED` | catalog-only | A DRAFT expense isn't yet a decision point. |
| `EXPENSE_APPROVAL_REQUIRED` | **LIVE** | `expenses.Expense` -> `submitted`. |
| `EXPENSE_APPROVED` | **LIVE** | `expenses.Expense` -> `approved` — self-notifies the submitter. |
| `EXPENSE_REJECTED` | **LIVE** | `expenses.Expense` -> `rejected` — self-notifies the submitter with the reason. |
| `ACCOUNTING_INTEGRITY_ALERT` | **LIVE** | Periodic: `balance_sheet()["is_balanced"]` is False for the current fiscal year. CRITICAL, mandatory in-app. |
| `PROMOTION_STARTED` | catalog-only | A promotion activated by a staff action already gets that action's own response; a start-time reminder needs a scheduler more granular than an hourly sweep to be timely, deferred. |
| `PROMOTION_ENDING_SOON` | **LIVE** | Periodic: `promotions.Promotion` ACTIVE, `end_at` within the configured window (default 1 day). |
| `PROMOTION_EXPIRED` | catalog-only | `computed_status` already answers this on read (Phase 19); a push notification the moment it expires adds little over the ENDING_SOON reminder already given. |
| `COUPON_NEAR_LIMIT` | **LIVE** | Periodic: `usage_count / usage_limit` >= threshold (default 90%). |
| `COUPON_EXPIRED` | catalog-only | Coupons don't carry their own end date independent of their promotion's in this schema. |
| `LOYALTY_REWARD_EARNED` / `_REDEEMED` / `LOYALTY_POINTS_EXPIRING` / `LOYALTY_TIER_CHANGED` | catalog-only | These are inherently CUSTOMER-facing notifications, but `Customer` (Phase 11) is not a `User` and has no authentication/inbox anywhere in this ERP — there is no recipient to deliver into yet. Deferred to the future customer-portal/e-commerce phase the project's own roadmap already anticipates. |
| `EMPLOYEE_ACTION_REQUIRED` | catalog-only | Every concrete "action required" this ERP has (expense/purchase/return approval) is already its own specific, more useful type above; a generic catch-all would just duplicate them. |
| `SECURITY_ALERT` | **LIVE** | Two concrete triggers only (see `NOTIFICATION_PERMISSIONS.md`/architecture doc): 5 consecutive failed logins (self-notify), and a password change (self-notify). "New login/device" and generic "suspicious access" need a device-fingerprint system that doesn't exist in this project. CRITICAL, mandatory in-app. |
| `SYSTEM_ERROR` | catalog-only | Reserved for a future real task-queue/integration-failure hook — this phase's own delivery failures are handled via `NotificationDelivery.status`, not a second notification about the notification system. |
| `DAILY_DIGEST` / `WEEKLY_DIGEST` | **LIVE** | Periodic, opt-in (`NotificationSettings.daily_digest_enabled`/`weekly_digest_enabled`); content built entirely from `apps.reports.selectors.dashboard.business_dashboard()`. |

## Severity vs Priority (spec section 55)

Independent axes, never conflated:

- **Severity** — how bad is the underlying situation (INFO/SUCCESS/
  WARNING/ERROR/CRITICAL).
- **Priority** — how urgently a human needs to look at it (LOW/NORMAL/
  HIGH/URGENT) — used to decide whether quiet hours may defer an
  external send (`NotificationSettings.in_quiet_hours`, never applied to
  URGENT priority or a CRITICAL type).
