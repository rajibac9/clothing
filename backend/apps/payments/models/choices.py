from django.db import models


class PaymentStatus(models.TextChoices):
    """
    The Payment AGGREGATE's own status (spec section 3) — never confused
    with a PaymentTransaction's own status, and never mixed with
    SalesOrder.status (spec section 25: two independent state machines).
    OVERPAID is a real, valid value kept in the schema for completeness
    but never actually reachable through this phase's own enforced
    logic — overpayment is rejected outright at transaction-creation
    time (spec section 20: "Prefer rejecting overpayment"), the same
    "defined but currently unreachable" precedent
    `SalesOrderStatus.PROCESSING`/`TransferStatus.IN_TRANSIT` already
    established.
    """

    UNPAID = "unpaid", "Unpaid"
    PARTIALLY_PAID = "partially_paid", "Partially Paid"
    PAID = "paid", "Paid"
    OVERPAID = "overpaid", "Overpaid"
    REFUNDED = "refunded", "Refunded"
    PARTIALLY_REFUNDED = "partially_refunded", "Partially Refunded"
    CANCELLED = "cancelled", "Cancelled"


class TransactionType(models.TextChoices):
    """
    A refund is a PaymentTransaction too — `REFUND` here, never a
    separate `Refund` model (spec sections 3, 32-33 are explicit:
    "Refunds should be represented as separate transactions"). See
    `PaymentTransaction.refund_of`/`refund_reason`.
    """

    PAYMENT = "payment", "Payment"
    REFUND = "refund", "Refund"


class TransactionStatus(models.TextChoices):
    """
    PENDING -> PROCESSING -> SUCCESS/FAILED/CANCELLED. SUCCESS, FAILED,
    and CANCELLED are all TERMINAL (spec section 21: "Do not allow
    FAILED -> SUCCESS without a legitimate retry/new transaction flow")
    — see `PaymentTransaction.save()`'s own immutability guard and
    `TERMINAL_STATUSES` below.
    """

    PENDING = "pending", "Pending"
    PROCESSING = "processing", "Processing"
    SUCCESS = "success", "Success"
    FAILED = "failed", "Failed"
    CANCELLED = "cancelled", "Cancelled"

    @classmethod
    def terminal_statuses(cls):
        return {cls.SUCCESS, cls.FAILED, cls.CANCELLED}


class PaymentMethodType(models.TextChoices):
    """
    HOW the customer pays — never WHO processes it (that's
    `PaymentProvider`, spec section 10). Deliberately a small, generic,
    globally-reusable set — no Nepal-specific or region-specific values
    baked into the type itself (a tenant's own `PaymentMethod.name`,
    e.g. "eSewa" or "Khalti", carries that distinction instead — see
    `models/payment_method.py`'s own docstring).
    """

    CASH = "cash", "Cash"
    CARD = "card", "Card"
    BANK_TRANSFER = "bank_transfer", "Bank Transfer"
    DIGITAL_WALLET = "digital_wallet", "Digital Wallet"
    MOBILE_PAYMENT = "mobile_payment", "Mobile Payment"
    OTHER = "other", "Other"
