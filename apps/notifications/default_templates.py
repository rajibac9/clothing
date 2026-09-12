"""
Built-in English wording for every `NotificationType` a signal/task in
this app actually creates (see `constants.LIVE_EVENT_TYPES`). Looked up
by `services.render_notification` whenever no active `NotificationTemplate`
override exists for a business — see that model's own docstring.

`{{variable}}` placeholders only (spec section 58) — every variable used
below is documented in `docs/notifications/NOTIFICATION_TYPES.md` and
supplied by the emitting signal/task via `events.NotificationEvent.context`.
"""

from .choices import NotificationType

N = NotificationType

DEFAULT_TEMPLATES = {
    N.SALE_CANCELLED: ("Sale Cancelled", "Sale {{order_number}} was cancelled."),
    N.LARGE_SALE: ("Large Sale", "Sale {{order_number}} totaled {{currency}} {{amount}}."),
    N.LARGE_DISCOUNT: ("Large Discount", "Order {{order_number}} was confirmed with a {{discount_percent}}% discount."),
    N.PAYMENT_FAILED: ("Payment Failed", "A payment of {{currency}} {{amount}} failed ({{failure_code}})."),
    N.PAYMENT_REFUNDED: ("Payment Refunded", "A refund of {{currency}} {{amount}} was completed."),
    N.PURCHASE_APPROVAL_REQUIRED: ("Purchase Approval Required", "Purchase order {{po_number}} is waiting for your approval."),
    N.PURCHASE_RECEIVED: ("Purchase Order Received", "Purchase order {{po_number}} has been received."),
    N.PURCHASE_CANCELLED: ("Purchase Order Cancelled", "Purchase order {{po_number}} was cancelled."),
    N.LOW_STOCK: (
        "Low Stock",
        "{{product_name}} (SKU {{sku}}) at {{warehouse_name}} is at or below its reorder level "
        "({{available_quantity}} available, reorder level {{reorder_level}}).",
    ),
    N.OUT_OF_STOCK: ("Out of Stock", "{{product_name}} (SKU {{sku}}) at {{warehouse_name}} is out of stock."),
    N.RETURN_APPROVAL_REQUIRED: ("Return Requires Approval", "Return {{return_number}} is waiting for your approval."),
    N.HIGH_VALUE_RETURN: ("High-Value Return", "Return {{return_number}} has a refund amount of {{currency}} {{amount}}."),
    N.REFUND_COMPLETED: ("Refund Completed", "The refund for return {{return_number}} has been completed."),
    N.EXPENSE_APPROVAL_REQUIRED: ("Expense Approval Required", "Expense {{expense_number}} is waiting for your approval."),
    N.EXPENSE_APPROVED: ("Expense Approved", "Your expense {{expense_number}} was approved."),
    N.EXPENSE_REJECTED: ("Expense Rejected", "Your expense {{expense_number}} was rejected: {{reason}}"),
    N.ACCOUNTING_INTEGRITY_ALERT: (
        "Accounting Integrity Alert",
        "The balance sheet does not balance as of {{as_of_date}}: assets {{currency}} {{total_assets}} vs "
        "liabilities + equity {{currency}} {{total_liabilities_and_equity}}.",
    ),
    N.PROMOTION_ENDING_SOON: ("Promotion Ending Soon", "Promotion \"{{promotion_name}}\" ends on {{end_date}}."),
    N.COUPON_NEAR_LIMIT: (
        "Coupon Near Limit",
        "Coupon {{coupon_code}} has used {{usage_count}} of {{usage_limit}} allowed redemptions.",
    ),
    N.SECURITY_ALERT: ("Security Alert", "{{security_message}}"),
    N.DAILY_DIGEST: ("Daily ERP Summary", "{{digest_body}}"),
    N.WEEKLY_DIGEST: ("Weekly ERP Summary", "{{digest_body}}"),
}
