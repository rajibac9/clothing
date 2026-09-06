"""
Reusable foundation for FUTURE tenant-owned business models.

Nothing in Phase 02 concretely uses this yet — Phase 02 builds no
business modules — but every model a later phase adds for products,
customers, suppliers, sales, warehouses, branches, expenses, etc. should
inherit TenantOwnedModel from the moment it's introduced, rather than
each app re-inventing its own tenant FK/index/manager.

Tenant and TenantMembership themselves do NOT inherit this: they aren't
data a tenant owns, they're the platform-level records that define what
a tenant *is* and who belongs to it. See models/tenant.py and
models/membership.py.
"""

from django.db import models


class TenantOwnedQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        """
        The one sanctioned way to scope a tenant-owned queryset to a
        single business. Prefer TenantScopedQuerySetMixin
        (apps/tenants/mixins.py) in views so a future author of, say,
        ProductViewSet doesn't have to remember to call this by hand —
        the mixin calls it for them.
        """
        return self.filter(tenant=tenant)


class TenantOwnedManager(models.Manager):
    def get_queryset(self):
        return TenantOwnedQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class TenantOwnedModel(models.Model):
    """
    Abstract base for any model that belongs to exactly one tenant.

    Example future usage:

        class Product(TenantOwnedModel):
            sku = models.CharField(max_length=64)
            ...

            class Meta(TenantOwnedModel.Meta):
                constraints = [
                    models.UniqueConstraint(
                        fields=["tenant", "sku"],
                        name="unique_product_sku_per_tenant",
                    ),
                ]

    IMPORTANT — tenant-scoped uniqueness: a global uniqueness constraint
    on a natural key (SKU, invoice number, customer code, ...) is almost
    always wrong for tenant-owned data, because two unrelated businesses
    will legitimately reuse the same code (two shops both stocking a
    "SHIRT001"). Scope the constraint to (tenant, <natural key>) instead,
    as shown above — never on the natural key alone.
    """

    tenant = models.ForeignKey(
        "tenants.Tenant",
        # Tenant hard-delete is not exposed through any API (see
        # Tenant.status for normal lifecycle management) — CASCADE here
        # is a safety net for the rare, deliberate admin-level purge, not
        # a path any ordinary request can trigger.
        on_delete=models.CASCADE,
        related_name="%(app_label)s_%(class)s_set",
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantOwnedManager()

    class Meta:
        abstract = True
        indexes = [
            models.Index(fields=["tenant", "created_at"]),
        ]
