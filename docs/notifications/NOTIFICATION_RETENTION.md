# Notification Retention (Phase 22)

## Defaults (spec section 76 — configurable, never unlimited)

| Category | Retention |
|---|---|
| Ordinary notifications (`constants.CRITICAL_TYPES` excluded) | `DEFAULT_RETENTION_DAYS` = 180 days |
| Critical (`SECURITY_ALERT`, `ACCOUNTING_INTEGRITY_ALERT`, `SYSTEM_ERROR`) | `CRITICAL_RETENTION_DAYS` = 365 days |
| A row with an explicit `expires_at` set | Always honored first, regardless of type |

Not yet tenant-configurable (no settings UI this phase) — the constants
are the single place a future phase would expose per-tenant retention
policy, without changing the cleanup logic itself.

## Cleanup (spec section 77)

`manage.py cleanup_notifications` (`tasks.cleanup_expired_notifications`)
— a HARD DELETE past the relevant cutoff. Suggested cron: once daily.
Never deletes a critical-type row before its own longer window, and
never touches a row before whichever cutoff (explicit `expires_at`, or
category default) actually applies to it.

## Why hard delete, not soft delete/archive

Every other historical/ledger record in this project that must NEVER
disappear (`StockMovement`, `PaymentTransaction`, `LoyaltyPointTransaction`,
`JournalEntry`) is a genuine ACCOUNTING/AUDIT record with real
compliance weight. A `Notification` is a delivery/inbox record, not a
system of record for the underlying business event — the SALE/PAYMENT/
EXPENSE/etc. itself is still fully recorded in its own owning app
regardless of whether the notification that once pointed at it has since
aged out. Retention here is about inbox hygiene and storage growth
(spec section 75's own performance framing), not about erasing history.

## Audit (spec section 81)

Every notification-system action worth auditing is logged via this
project's standard structured-logging convention (`logger.info(...)`,
`erpfornepal.notifications` logger) — never a new audit-log model,
consistent with how every other phase in this project records an
"audit" event (see Phase 21's own `reports.export` precedent):
`notifications.event_emitted`, `notifications.email_delivered`,
`notifications.email_delivery_failed`, `notifications.cleanup_ran`,
`notifications.signal_handler_failed`.
