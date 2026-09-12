"""
Non-model constants: the alert/notification classification tables and
the built-in default rule catalog (spec section 31 — "provide sensible
defaults"), plus a few operational limits.

Everything here is a plain Python data structure, not a database row —
`rules.resolve_effective_rule()` falls back to `DEFAULT_ALERT_RULES`
only when a tenant has not configured its own `AlertRule` for that event
type, the exact same "row optional, code supplies the default" precedent
`apps.inventory.services.stock` already established for `InventorySettings`
(`InventorySettings.objects.filter(tenant=tenant).first()`, never a
signal that force-creates one) — nobody has to run a seed command before
a single alert can fire, but every tenant can override any of it later.
"""

from datetime import timedelta

from .choices import DeliveryChannel, NotificationPriority, NotificationSeverity, NotificationType, RuleComparison

N = NotificationType

# ---------------------------------------------------------------------------
# Notification vs Alert (spec section 5) — derived from notification_type,
# never an independently stored column (Development Rule 60's own
# reasoning: "is this an alert" reduces to "is notification_type one of
# these", so a second boolean would only ever be able to agree or drift).
# ---------------------------------------------------------------------------
ALERT_TYPES = frozenset(
    {
        N.LARGE_SALE,
        N.LARGE_DISCOUNT,
        N.PAYMENT_FAILED,
        N.PURCHASE_APPROVAL_REQUIRED,
        N.LOW_STOCK,
        N.OUT_OF_STOCK,
        N.OVERSTOCK,
        N.CUSTOMER_PAYMENT_DUE,
        N.CUSTOMER_PAYMENT_OVERDUE,
        N.SUPPLIER_PAYMENT_DUE,
        N.SUPPLIER_PAYMENT_OVERDUE,
        N.INVOICE_DUE,
        N.INVOICE_OVERDUE,
        N.RETURN_APPROVAL_REQUIRED,
        N.HIGH_VALUE_RETURN,
        N.EXPENSE_APPROVAL_REQUIRED,
        N.ACCOUNTING_INTEGRITY_ALERT,
        N.COUPON_NEAR_LIMIT,
        N.EMPLOYEE_ACTION_REQUIRED,
        N.SECURITY_ALERT,
        N.SYSTEM_ERROR,
    }
)

# ---------------------------------------------------------------------------
# Critical (spec section 33): mandatory — a user's NotificationPreference
# can never turn the IN_APP copy of one of these off (email/push toggles
# still apply). Enforced in `services.get_effective_channels`.
# ---------------------------------------------------------------------------
CRITICAL_TYPES = frozenset({N.SECURITY_ALERT, N.ACCOUNTING_INTEGRITY_ALERT, N.SYSTEM_ERROR})

# ---------------------------------------------------------------------------
# Event types this phase actually wires a real signal/periodic check for
# (see signals.py + management/commands/run_periodic_alert_checks.py).
# Every other NotificationType is a real, seeded, catalog value (a future
# phase can start emitting it with no migration) but nothing in THIS
# phase ever calls emit_event() with it — see docs/notifications/
# NOTIFICATION_TYPES.md for the documented reason per type.
# ---------------------------------------------------------------------------
LIVE_EVENT_TYPES = frozenset(
    {
        N.SALE_CANCELLED,
        N.LARGE_SALE,
        N.LARGE_DISCOUNT,
        N.PAYMENT_FAILED,
        N.PAYMENT_REFUNDED,
        N.PURCHASE_APPROVAL_REQUIRED,
        N.PURCHASE_RECEIVED,
        N.PURCHASE_CANCELLED,
        N.LOW_STOCK,
        N.OUT_OF_STOCK,
        N.RETURN_APPROVAL_REQUIRED,
        N.HIGH_VALUE_RETURN,
        N.REFUND_COMPLETED,
        N.EXPENSE_APPROVAL_REQUIRED,
        N.EXPENSE_APPROVED,
        N.EXPENSE_REJECTED,
        N.ACCOUNTING_INTEGRITY_ALERT,
        N.PROMOTION_ENDING_SOON,
        N.COUPON_NEAR_LIMIT,
        N.SECURITY_ALERT,
        N.DAILY_DIGEST,
        N.WEEKLY_DIGEST,
    }
)

# ---------------------------------------------------------------------------
# Default rule catalog (spec sections 30-31, 84-85). `permission_code`
# names a REAL, already-seeded Phase 04 (or this phase's own) permission
# code — never a role name (Development Rule: RBAC only, never
# hard-coded roles). `threshold`/`comparison` are None for event types
# whose "is this significant" question is answered by existing domain
# data instead (e.g. LOW_STOCK already has `InventoryBalance.reorder_level`
# — spec section 10: "do not hard-code thresholds").
# ---------------------------------------------------------------------------
DEFAULT_ALERT_RULES = {
    N.SALE_CANCELLED: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="sales.order.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.LARGE_SALE: dict(
        severity=NotificationSeverity.SUCCESS, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="sales.order_cost.view",
        threshold="100000", cooldown_minutes=0,
    ),
    N.LARGE_DISCOUNT: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.HIGH,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="sales.discount.approve",
        threshold="20", cooldown_minutes=0,  # percent
    ),
    N.PAYMENT_FAILED: dict(
        severity=NotificationSeverity.ERROR, priority=NotificationPriority.HIGH,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="payments.payment.view",
        threshold=None, cooldown_minutes=15,
    ),
    N.PAYMENT_REFUNDED: dict(
        severity=NotificationSeverity.INFO, priority=NotificationPriority.LOW,
        channels=[DeliveryChannel.IN_APP], permission_code="payments.refund.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.PURCHASE_APPROVAL_REQUIRED: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.HIGH,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="purchasing.purchase_order.approve",
        threshold=None, cooldown_minutes=0,
    ),
    N.PURCHASE_RECEIVED: dict(
        severity=NotificationSeverity.SUCCESS, priority=NotificationPriority.LOW,
        channels=[DeliveryChannel.IN_APP], permission_code="purchasing.purchase_order.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.PURCHASE_CANCELLED: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="purchasing.purchase_order.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.LOW_STOCK: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="inventory.stock.view",
        threshold=None, cooldown_minutes=0,  # dedup via ACTIVE-alert uniqueness, not cooldown
    ),
    N.OUT_OF_STOCK: dict(
        severity=NotificationSeverity.ERROR, priority=NotificationPriority.HIGH,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="inventory.stock.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.RETURN_APPROVAL_REQUIRED: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="returns.return.approve",
        threshold=None, cooldown_minutes=0,
    ),
    N.HIGH_VALUE_RETURN: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.HIGH,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="returns.return.approve",
        threshold="20000", cooldown_minutes=0,
    ),
    N.REFUND_COMPLETED: dict(
        severity=NotificationSeverity.INFO, priority=NotificationPriority.LOW,
        channels=[DeliveryChannel.IN_APP], permission_code="returns.return.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.EXPENSE_APPROVAL_REQUIRED: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="expenses.expense.approve",
        threshold=None, cooldown_minutes=0,
    ),
    N.EXPENSE_APPROVED: dict(
        severity=NotificationSeverity.SUCCESS, priority=NotificationPriority.LOW,
        channels=[DeliveryChannel.IN_APP], permission_code="expenses.expense.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.EXPENSE_REJECTED: dict(
        severity=NotificationSeverity.WARNING, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="expenses.expense.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.ACCOUNTING_INTEGRITY_ALERT: dict(
        severity=NotificationSeverity.CRITICAL, priority=NotificationPriority.URGENT,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="notifications.notification.manage",
        threshold=None, cooldown_minutes=60,
    ),
    N.PROMOTION_ENDING_SOON: dict(
        severity=NotificationSeverity.INFO, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="promotions.promotion.update",
        threshold="1", comparison=RuleComparison.LTE, cooldown_minutes=1440,
        # threshold = days-before-end to start alerting (days_left <= threshold);
        # cooldown = 1/day so it doesn't re-fire on every periodic sweep.
    ),
    N.COUPON_NEAR_LIMIT: dict(
        severity=NotificationSeverity.INFO, priority=NotificationPriority.NORMAL,
        channels=[DeliveryChannel.IN_APP], permission_code="promotions.coupon.update",
        threshold="90", cooldown_minutes=1440,  # percent of usage_limit consumed
    ),
    N.SECURITY_ALERT: dict(
        severity=NotificationSeverity.CRITICAL, priority=NotificationPriority.URGENT,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code=None,  # self-notified, see signals.py
        threshold=None, cooldown_minutes=15,
    ),
    N.DAILY_DIGEST: dict(
        severity=NotificationSeverity.INFO, priority=NotificationPriority.LOW,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="reports.dashboard.view",
        threshold=None, cooldown_minutes=0,
    ),
    N.WEEKLY_DIGEST: dict(
        severity=NotificationSeverity.INFO, priority=NotificationPriority.LOW,
        channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL], permission_code="reports.dashboard.view",
        threshold=None, cooldown_minutes=0,
    ),
}

# Channels with a real implementation (channels/in_app.py, channels/email.py).
# PUSH/SMS/WHATSAPP are schema-valid but rejected at AlertRule save time
# with a clear error (spec sections 44-46) — never silently dropped.
IMPLEMENTED_CHANNELS = frozenset({DeliveryChannel.IN_APP, DeliveryChannel.EMAIL})

# spec section 41: bounded retries, never forever.
MAX_DELIVERY_ATTEMPTS = 3

# spec section 76: default retention. Configurable per call, not per-tenant
# yet (no UI for it this phase) — see tasks.cleanup_expired_notifications.
DEFAULT_RETENTION_DAYS = 180
# Security/audit-flavored critical types keep a longer trail by default.
CRITICAL_RETENTION_DAYS = 365

# spec section 96 / performance: how far back "recent" lists reasonably
# reach without an explicit filter — the list endpoint is paginated
# regardless (common.pagination), this only bounds the unread-count query.
UNREAD_COUNT_MAX_AGE = timedelta(days=CRITICAL_RETENTION_DAYS)

# spec sections 17-19: "large"/"high-value" thresholds are configurable
# via AlertRule.threshold_value; these are only the DEFAULT_ALERT_RULES
# seed values above, in the tenant's own currency's smallest sensible
# unit (never re-hardcoded anywhere else in this app).
