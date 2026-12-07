"""
ProductOwnedModel — the Product-level analogue of
apps.businesses.models.BusinessOwnedModel and
apps.tenants.models.TenantOwnedModel: for models owned by a Product
(ProductVariant) rather than directly by a Tenant.

Phase 07 spec section 10 prefers exactly this: "Tenant -> Product ->
ProductVariant... the variant derives tenant ownership through Product"
and warns against a redundant, independently-settable `tenant` field
that could disagree with `product.tenant`. Rather than add a second FK
and a consistency check, ProductVariant has no `tenant` column at
all — the same choice already made for Branch/Warehouse (own the
business, not a duplicate tenant reference) and repeated here one level
deeper. `.for_tenant(tenant)` has the same name/signature as the other
two *OwnedModel bases for exactly one reason: so
apps.tenants.mixins.TenantScopedQuerySetMixin keeps working unchanged —
it just resolves one join deeper again (`product__tenant`).
"""

from django.db import models


class ProductOwnedQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        return self.filter(product__tenant=tenant)


class ProductOwnedManager(models.Manager):
    def get_queryset(self):
        return ProductOwnedQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class ProductOwnedModel(models.Model):
    product = models.ForeignKey(
        "products.Product",
        on_delete=models.CASCADE,
        related_name="%(class)ss",
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = ProductOwnedManager()

    class Meta:
        abstract = True
