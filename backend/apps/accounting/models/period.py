"""
AccountingPeriod (Phase 17 spec section 10). A plain `models.Model`
(like `SalesOrderLine`/`ExpenseAttachment`) — tenant/business reached
via `fiscal_year.business`, never its own direct FK, since a period
never exists independently of its fiscal year.

Non-overlap and fiscal-year-membership are enforced in the SERVICE
layer (`services/periods.py`) — a DB-level "no overlapping date range
per fiscal year" constraint would need a Postgres exclusion constraint
(`EXCLUDE USING gist`), a heavier tool this project hasn't reached for
anywhere yet; the same defense-in-depth discipline used throughout this
project (service validation first, a plain uniqueness/CHECK constraint
as the backstop) applies here via `period_number` uniqueness instead.
"""

from django.db import models

from .choices import AccountingPeriodStatus


class AccountingPeriod(models.Model):
    fiscal_year = models.ForeignKey("accounting.FiscalYear", on_delete=models.PROTECT, related_name="periods")

    name = models.CharField(max_length=100, help_text="e.g. 'July 2025'.")
    period_number = models.PositiveSmallIntegerField(help_text="1-based sequence within the fiscal year.")
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=10, choices=AccountingPeriodStatus.choices, default=AccountingPeriodStatus.OPEN, db_index=True)

    closed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    closed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["fiscal_year_id", "period_number"]
        constraints = [
            models.UniqueConstraint(fields=["fiscal_year", "period_number"], name="unique_period_number_per_fiscal_year"),
            models.CheckConstraint(condition=models.Q(start_date__lt=models.F("end_date")), name="accounting_period_start_before_end"),
        ]
        indexes = [
            models.Index(fields=["fiscal_year", "status"]),
            models.Index(fields=["start_date", "end_date"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.status})"
