"""
Brand — tenant-scoped, and deliberately unrelated to Category (Phase 06
spec section 21): "Mobile Phones" is a category, "Samsung" is a brand,
and a product picks at most one of each independently.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel


class Brand(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170)
    description = models.TextField(blank=True)
    logo = models.URLField(blank=True)
    website = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("slug"), "tenant", name="unique_brand_slug_per_tenant_ci"),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return self.name
