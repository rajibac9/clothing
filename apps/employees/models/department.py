"""
Department (Phase 18 spec section 11). `BusinessOwnedModel` — the
Development Rule 53 exception, per the spec's own explicit field list
naming `business` (unlike Phase 16's `ExpenseCategory`, whose spec
field list only ever named `tenant`) — a genuine spec-driven choice,
not an arbitrary inconsistency with that earlier precedent.

`manager` references `employees.Employee` by string — the two models
are mutually referential (an Employee belongs to a Department; a
Department may be headed by an Employee) — Django resolves the
circular string reference at app-loading time, exactly like
`Account.parent`/`ExpenseCategory.parent` already resolve `"self"`.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.businesses.models import BusinessOwnedModel


class Department(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    name = models.CharField(max_length=150)
    code = models.CharField(max_length=32, help_text="Short code, unique within the business (case-insensitively).")
    description = models.TextField(blank=True)
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children",
        help_text="Optional parent for hierarchy — a tenant's own org chart, never a fixed industry structure.",
    )
    manager = models.ForeignKey(
        "employees.Employee", null=True, blank=True, on_delete=models.SET_NULL, related_name="managed_departments",
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_department_code_per_business"),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["parent"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.parent_id and self.pk and self.parent_id == self.pk:
            raise ValidationError({"parent": "A department cannot be its own parent."})
