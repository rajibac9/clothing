"""
JobPosition (Phase 18 spec section 12). `BusinessOwnedModel`, same
reasoning as `Department`.

NEVER GRANTS PERMISSIONS (spec's own explicit, emphasized rule): this
model has no relationship whatsoever to `apps.roles.Role`/`Permission`
— "Store Manager" the job title and "STORE_MANAGER" the RBAC role are
two completely independent concepts that happen to share a name. An
`Employee.position` change never touches `TenantMembershipRole`.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from apps.businesses.models import BusinessOwnedModel


class JobPosition(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    department = models.ForeignKey(
        "employees.Department", null=True, blank=True, on_delete=models.PROTECT, related_name="positions",
    )
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=32, help_text="Short code, unique within the business (case-insensitively).")
    description = models.TextField(blank=True)
    level = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Optional seniority ranking — a tenant's own scale, never a fixed enum.")

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_job_position_code_per_business"),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["department"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
