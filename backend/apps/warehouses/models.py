"""
Warehouse — an inventory location belonging to one Business, and
OPTIONALLY to one Branch of that same business.

`branch = NULL` is a valid, first-class state — a central/distribution
warehouse serving the whole business rather than one location (Phase 05
spec section 16). When `branch` IS set, `clean()` enforces it belongs to
the SAME business as the warehouse — a warehouse can never silently
attach to another business's branch.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from common.validators import COUNTRY_CODE_VALIDATOR

from apps.businesses.models import BusinessOwnedModel


class WarehouseType(models.TextChoices):
    CENTRAL = "central", "Central"
    BRANCH = "branch", "Branch"
    DISTRIBUTION = "distribution", "Distribution"
    STORAGE = "storage", "Storage"
    TRANSIT = "transit", "Transit"
    OTHER = "other", "Other"


class Warehouse(BusinessOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    branch = models.ForeignKey(
        "branches.Branch",
        null=True,
        blank=True,
        on_delete=models.PROTECT,  # branches are never hard-deleted anyway; this is a defensive backstop
        related_name="warehouses",
        help_text="Null for a central warehouse serving the whole business.",
    )
    name = models.CharField(max_length=255)
    code = models.CharField(
        max_length=20, help_text="Short code, unique within the business (case-insensitively), e.g. 'MAIN'."
    )
    warehouse_type = models.CharField(max_length=20, choices=WarehouseType.choices, default=WarehouseType.OTHER)
    description = models.TextField(blank=True)

    address_line_1 = models.CharField(max_length=255, blank=True)
    address_line_2 = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state_province = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    country = models.CharField(max_length=2, blank=True, validators=[COUNTRY_CODE_VALIDATOR])

    is_active = models.BooleanField(default=True)
    is_default = models.BooleanField(
        default=False,
        help_text="At most one default warehouse per business (not per branch) — enforced by a DB constraint.",
    )

    class Meta:
        ordering = ["business_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_warehouse_code_per_business_ci"),
            models.UniqueConstraint(
                fields=["business"],
                condition=models.Q(is_default=True),
                name="unique_default_warehouse_per_business",
            ),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["branch"]),
            models.Index(fields=["code"]),
        ]

    def clean(self):
        super().clean()
        if self.branch_id and self.business_id and self.branch.business_id != self.business_id:
            raise ValidationError({"branch": "This branch does not belong to the same business as the warehouse."})

    def __str__(self):
        return f"{self.name} ({self.code})"
