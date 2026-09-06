"""
Branch — a physical/operating location belonging to one Business.

Inherits apps.businesses.models.BusinessOwnedModel (not
apps.tenants.models.TenantOwnedModel) — see that module's docstring for
why. Reachable from a Tenant as `tenant.business_profile.branches_branch_set`
(Django's default related_name for the inherited abstract FK), though
callers should generally just query `Branch.objects.for_tenant(tenant)`
or `Branch.objects.filter(business=profile)` instead of relying on that
name directly.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from common.validators import COUNTRY_CODE_VALIDATOR

from apps.businesses.models import BusinessOwnedModel


class Branch(BusinessOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    name = models.CharField(max_length=255)
    code = models.CharField(
        max_length=20,
        help_text="Short human-readable code, unique within the business (case-insensitively), e.g. 'KTM'.",
    )
    description = models.TextField(blank=True)
    phone = models.CharField(max_length=32, blank=True)
    email = models.EmailField(blank=True)

    address_line_1 = models.CharField(max_length=255, blank=True)
    address_line_2 = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state_province = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    country = models.CharField(max_length=2, blank=True, validators=[COUNTRY_CODE_VALIDATOR])
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    is_active = models.BooleanField(default=True)
    is_default = models.BooleanField(
        default=False, help_text="At most one default branch per business — enforced by a DB constraint."
    )

    class Meta:
        ordering = ["business_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_branch_code_per_business_ci"),
            models.UniqueConstraint(
                fields=["business"], condition=models.Q(is_default=True), name="unique_default_branch_per_business"
            ),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["code"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"
