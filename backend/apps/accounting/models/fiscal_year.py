"""
FiscalYear (Phase 17 spec section 9). `BusinessOwnedModel` — same
Development Rule 53 exception as `Account`. `is_current` uses the same
partial-`UniqueConstraint` technique `Branch`/`Warehouse` already use
for `is_default` (Phase 05) — Postgres enforces "at most one current
fiscal year per business" for free, no service-layer race window.

DATES ARE EXPLICIT, NEVER ASSUMED CALENDAR-YEAR (spec: "Do not assume
every business uses January-December") — `start_date`/`end_date` are
plain, tenant-chosen `DateField`s.
"""

import uuid

from django.db import models

from apps.businesses.models import BusinessOwnedModel

from .choices import FiscalYearStatus


class FiscalYear(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    name = models.CharField(max_length=100, help_text="e.g. 'FY 2025-26'.")
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=10, choices=FiscalYearStatus.choices, default=FiscalYearStatus.OPEN, db_index=True)
    is_current = models.BooleanField(default=False)

    closed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    closed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(fields=["business"], condition=models.Q(is_current=True), name="unique_current_fiscal_year_per_business"),
            models.CheckConstraint(condition=models.Q(start_date__lt=models.F("end_date")), name="fiscal_year_start_before_end"),
        ]
        indexes = [models.Index(fields=["business", "status"])]

    def __str__(self):
        return f"{self.name} ({self.status})"
