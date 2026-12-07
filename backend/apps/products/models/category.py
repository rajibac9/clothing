"""
Category — a tenant's own product-organization tree. Arbitrary depth via
a self-referencing `parent`, not a hard-coded category/subcategory split
— see clean() for the cycle/cross-tenant guards that makes self-reference
safe.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel


class Category(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170)
    description = models.TextField(blank=True)
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.PROTECT,  # never let a hard-delete silently orphan children
        related_name="children",
    )
    image = models.URLField(
        blank=True, help_text="URL of an externally-hosted image — see Tenant.logo for why (Phase 02)."
    )
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["tenant_id", "sort_order", "name"]
        constraints = [
            models.UniqueConstraint(Lower("slug"), "tenant", name="unique_category_slug_per_tenant_ci"),
        ]
        indexes = [
            models.Index(fields=["tenant", "is_active"]),
            models.Index(fields=["parent"]),
        ]

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if self.parent_id is None:
            return

        if self.pk is not None and self.parent_id == self.pk:
            raise ValidationError({"parent": "A category cannot be its own parent."})

        if self.parent.tenant_id != self.tenant_id:
            raise ValidationError({"parent": "Parent category must belong to the same tenant."})

        # Walk up the ancestor chain looking for `self` — catches any
        # depth of cycle (A -> B -> C -> A), not just the direct
        # self-parent case above.
        ancestor = self.parent
        seen_ids = set()
        while ancestor is not None:
            if self.pk is not None and ancestor.pk == self.pk:
                raise ValidationError({"parent": "This would create a circular category hierarchy."})
            if ancestor.pk in seen_ids:
                break  # pre-existing corruption elsewhere; don't loop forever
            seen_ids.add(ancestor.pk)
            ancestor = ancestor.parent
