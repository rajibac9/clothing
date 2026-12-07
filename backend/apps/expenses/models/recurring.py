"""
RecurringExpenseTemplate (Phase 16 spec section 21) — a lightweight
foundation, deliberately NOT a scheduling engine. This project has no
Celery/task-queue infrastructure configured anywhere yet (checked
first, per spec section 4), so `generate_recurring_expenses` (a plain
management command, see that file) is the "foundation" a FUTURE cron/
Celery-beat/etc. setup can invoke — Phase 16 does not invent a
scheduler to run it. `services/recurring.py:generate_expense_from_template()`
is idempotent per (template, run date) — calling it twice for the same
scheduled date returns the SAME generated `Expense`, never a duplicate,
via the exact idempotency-key mechanism `create_expense()` already has.

Same `BusinessOwnedModel` ownership decision as `Expense` itself (see
that model's own docstring) — a template ultimately just prefills the
`Expense` fields it will generate.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.businesses.models import BusinessOwnedModel

from .choices import RecurringFrequency


class RecurringExpenseTemplate(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    category = models.ForeignKey("expenses.ExpenseCategory", on_delete=models.PROTECT, related_name="recurring_templates")
    payee = models.ForeignKey("expenses.ExpensePayee", null=True, blank=True, on_delete=models.PROTECT, related_name="recurring_templates")
    branch = models.ForeignKey("branches.Branch", null=True, blank=True, on_delete=models.PROTECT, related_name="recurring_expense_templates")
    warehouse = models.ForeignKey("warehouses.Warehouse", null=True, blank=True, on_delete=models.PROTECT, related_name="recurring_expense_templates")

    description = models.CharField(max_length=255, blank=True)
    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])
    subtotal = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    tax_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    payment_method = models.ForeignKey("payments.PaymentMethod", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    frequency = models.CharField(max_length=10, choices=RecurringFrequency.choices)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    next_run_date = models.DateField(db_index=True)

    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["next_run_date"]),
        ]

    def __str__(self):
        return f"Recurring: {self.description or self.category} ({self.frequency})"
