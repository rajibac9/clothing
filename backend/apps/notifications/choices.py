"""
Controlled vocabularies for Phase 22 (spec sections 7, 8, 42, 55).

Every axis below is its own, independent `TextChoices` — deliberately
never collapsed into one another, mirroring this project's established
"don't reuse one enum for two different questions" discipline (e.g.
Phase 14's `PaymentStatus` vs `TransactionStatus`):

- `NotificationSeverity` answers "how bad is the underlying situation?"
  (INFO/SUCCESS/WARNING/ERROR/CRITICAL).
- `NotificationPriority` answers "how urgently does a human need to look
  at this?" (LOW/NORMAL/HIGH/URGENT) — spec section 55 explicitly warns
  against confusing the two. A CRITICAL-severity accounting integrity
  alert is also URGENT; a WARNING-severity low-stock alert is merely
  NORMAL priority; these vary independently.
- `NotificationStatus` is the lifecycle Notification.status actually
  stores — shared by both plain notifications (which only ever move
  ACTIVE -> DISMISSED) and alerts (which may also reach ACKNOWLEDGED/
  RESOLVED/EXPIRED) per spec section 5's "both may use the same
  infrastructure". Whether a given row is "alert-shaped" at all is
  never a separate stored column — see `constants.ALERT_TYPES` and this
  module's own docstring note below the enum, the same "derive it,
  don't store it" choice `Promotion.computed_status` already made
  (Development Rule 61).
"""

from django.db import models


class NotificationSeverity(models.TextChoices):
    INFO = "info", "Info"
    SUCCESS = "success", "Success"
    WARNING = "warning", "Warning"
    ERROR = "error", "Error"
    CRITICAL = "critical", "Critical"


class NotificationPriority(models.TextChoices):
    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


class NotificationStatus(models.TextChoices):
    """spec section 13 (alert lifecycle) generalized to cover ordinary
    notifications too: a plain notification is created ACTIVE and can be
    DISMISSED; an alert can additionally be ACKNOWLEDGED/RESOLVED, or
    silently EXPIRE (retention policy — see `tasks.cleanup_expired_notifications`)."""

    ACTIVE = "active", "Active"
    ACKNOWLEDGED = "acknowledged", "Acknowledged"
    RESOLVED = "resolved", "Resolved"
    DISMISSED = "dismissed", "Dismissed"
    EXPIRED = "expired", "Expired"


class DeliveryChannel(models.TextChoices):
    """spec sections 43-46. Only IN_APP and EMAIL are actually wired to a
    real channel implementation this phase (`channels/in_app.py`,
    `channels/email.py`) — PUSH/SMS/WHATSAPP exist here so an `AlertRule`
    can name them in its schema-validated `channels` list, but
    `channels/push.py` is a deliberate stub (spec section 44) and SMS/
    WhatsApp are not implemented at all (spec sections 45-46: "do not
    send SMS without configured provider credentials"). See
    `channels.IMPLEMENTED_CHANNELS`."""

    IN_APP = "in_app", "In-App"
    EMAIL = "email", "Email"
    PUSH = "push", "Push"
    SMS = "sms", "SMS"
    WHATSAPP = "whatsapp", "WhatsApp"


class DeliveryStatus(models.TextChoices):
    """spec section 42 — tracked only for channels that involve an
    actual external send (Email today). In-app "delivery" is immediate
    DB availability and never gets a `NotificationDelivery` row at all
    (see `channels/in_app.py`)."""

    PENDING = "pending", "Pending"
    SENT = "sent", "Sent"
    DELIVERED = "delivered", "Delivered"
    FAILED = "failed", "Failed"
    CANCELLED = "cancelled", "Cancelled"


class RuleComparison(models.TextChoices):
    """The only comparison operators an `AlertRule.threshold_value` may
    use (spec section 83: "do not allow arbitrary Python/SQL
    expressions... use a controlled condition system")."""

    GTE = "gte", ">="
    GT = "gt", ">"
    LTE = "lte", "<="
    LT = "lt", "<"
    EQ = "eq", "=="


class NotificationType(models.TextChoices):
    """
    The full catalog from spec section 8 (plus the priority list in
    section 85). NOT every value here is wired to a live event this
    phase — see `constants.LIVE_EVENT_TYPES` and
    `docs/notifications/NOTIFICATION_TYPES.md` for exactly which ones
    are, and the documented, data-driven reason for each one that is
    catalog-only for now (e.g. no due-date field exists anywhere in this
    ERP for *_DUE/*_OVERDUE types — the same gap Phase 21's own
    AR/AP-aging report already found and reported as unavailable).
    Every value, once added, is never renamed or removed (Development
    Rule 18), so a catalog-only type today can be wired to a live event
    in a future phase with zero migration/compatibility concerns.
    """

    # Sales
    SALE_CREATED = "sale_created", "Sale Created"
    SALE_COMPLETED = "sale_completed", "Sale Completed"
    SALE_CANCELLED = "sale_cancelled", "Sale Cancelled"
    LARGE_SALE = "large_sale", "Large Sale"
    LARGE_DISCOUNT = "large_discount", "Large Discount"

    # Payments
    PAYMENT_RECEIVED = "payment_received", "Payment Received"
    PAYMENT_FAILED = "payment_failed", "Payment Failed"
    PAYMENT_REFUNDED = "payment_refunded", "Payment Refunded"

    # Purchasing
    PURCHASE_CREATED = "purchase_created", "Purchase Order Created"
    PURCHASE_APPROVAL_REQUIRED = "purchase_approval_required", "Purchase Approval Required"
    PURCHASE_RECEIVED = "purchase_received", "Purchase Order Received"
    PURCHASE_CANCELLED = "purchase_cancelled", "Purchase Order Cancelled"

    # Inventory
    LOW_STOCK = "low_stock", "Low Stock"
    OUT_OF_STOCK = "out_of_stock", "Out of Stock"
    OVERSTOCK = "overstock", "Overstock"

    # Customers / suppliers (financial due-date types — see module docstring)
    CUSTOMER_CREATED = "customer_created", "New Customer"
    CUSTOMER_PAYMENT_DUE = "customer_payment_due", "Customer Payment Due"
    CUSTOMER_PAYMENT_OVERDUE = "customer_payment_overdue", "Customer Payment Overdue"
    SUPPLIER_PAYMENT_DUE = "supplier_payment_due", "Supplier Payment Due"
    SUPPLIER_PAYMENT_OVERDUE = "supplier_payment_overdue", "Supplier Payment Overdue"
    INVOICE_DUE = "invoice_due", "Invoice Due"
    INVOICE_OVERDUE = "invoice_overdue", "Invoice Overdue"

    # Returns
    RETURN_CREATED = "return_created", "Return Created"
    RETURN_APPROVAL_REQUIRED = "return_approval_required", "Return Requires Approval"
    HIGH_VALUE_RETURN = "high_value_return", "High-Value Return"
    REFUND_COMPLETED = "refund_completed", "Refund Completed"

    # Expenses
    EXPENSE_CREATED = "expense_created", "Expense Created"
    EXPENSE_APPROVAL_REQUIRED = "expense_approval_required", "Expense Approval Required"
    EXPENSE_APPROVED = "expense_approved", "Expense Approved"
    EXPENSE_REJECTED = "expense_rejected", "Expense Rejected"

    # Accounting
    ACCOUNTING_INTEGRITY_ALERT = "accounting_integrity_alert", "Accounting Integrity Alert"

    # Promotions
    PROMOTION_STARTED = "promotion_started", "Promotion Started"
    PROMOTION_ENDING_SOON = "promotion_ending_soon", "Promotion Ending Soon"
    PROMOTION_EXPIRED = "promotion_expired", "Promotion Expired"
    COUPON_NEAR_LIMIT = "coupon_near_limit", "Coupon Near Limit"
    COUPON_EXPIRED = "coupon_expired", "Coupon Expired"

    # Loyalty (catalog-only — see module docstring: no customer-facing channel exists yet)
    LOYALTY_REWARD_EARNED = "loyalty_reward_earned", "Reward Earned"
    LOYALTY_REWARD_REDEEMED = "loyalty_reward_redeemed", "Reward Redeemed"
    LOYALTY_POINTS_EXPIRING = "loyalty_points_expiring", "Points Expiring"
    LOYALTY_TIER_CHANGED = "loyalty_tier_changed", "Tier Changed"

    # Employees
    EMPLOYEE_ACTION_REQUIRED = "employee_action_required", "Employee Action Required"

    # Security / system
    SECURITY_ALERT = "security_alert", "Security Alert"
    SYSTEM_ERROR = "system_error", "System Error"

    # Digests
    DAILY_DIGEST = "daily_digest", "Daily Summary"
    WEEKLY_DIGEST = "weekly_digest", "Weekly Summary"
