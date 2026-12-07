from django.db import models


class ExpenseStatus(models.TextChoices):
    """
    Phase 16 spec sections 12-13's own explicit lifecycle. Unlike
    `ReturnStatus` (Phase 15, a strictly linear DAG), `REJECTED` is NOT
    fully terminal here — the spec explicitly allows resubmission
    ("cannot be paid unless resubmitted through an explicit workflow"),
    so `REJECTED -> SUBMITTED` is a real, listed edge in
    `services/expenses.py`'s own `VALID_EXPENSE_TRANSITIONS`, handled by
    the SAME `submit_expense()` action as `DRAFT -> SUBMITTED` (one
    permission, one action, no separate "resubmit" verb needed).
    `PAID`/`CANCELLED` are the only truly terminal states — the spec's
    own explicit "do not allow PAID -> DRAFT/APPROVED, CANCELLED -> PAID
    without a clearly defined reversal process" is enforced by simply
    never listing those edges at all.
    """

    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    PAID = "paid", "Paid"
    CANCELLED = "cancelled", "Cancelled"

    @classmethod
    def terminal_statuses(cls):
        return {cls.PAID, cls.CANCELLED}


class PayeeType(models.TextChoices):
    SUPPLIER = "supplier", "Supplier"
    SERVICE_PROVIDER = "service_provider", "Service Provider"
    LANDLORD = "landlord", "Landlord"
    EMPLOYEE = "employee", "Employee"
    GOVERNMENT = "government", "Government"
    UTILITY_PROVIDER = "utility_provider", "Utility Provider"
    OTHER = "other", "Other"


class RecurringFrequency(models.TextChoices):
    WEEKLY = "weekly", "Weekly"
    MONTHLY = "monthly", "Monthly"
    QUARTERLY = "quarterly", "Quarterly"
    YEARLY = "yearly", "Yearly"
