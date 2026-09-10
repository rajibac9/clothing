"""
Promotion targets — one small typed join table per targetable dimension
(spec section 59's own preferred design over an unrestricted JSON field).
Each is a plain `models.Model` (not `TenantOwnedModel`) — tenant isolation
is reached through `promotion.business.tenant`, the same "no redundant,
independently-settable tenant column" discipline `SalesOrderLine`/
`EmployeeAddress` already established; the SERVICE layer (`services/
targets.py`) validates that the target's own tenant matches the
promotion's before ever creating a row here (Development Rule 12 — never
trust a client-supplied id).

`on_delete=PROTECT` throughout: a Product/Category/Brand/Customer/
CustomerGroup/Branch that a promotion still targets can never be silently
hard-deleted out from under it (mirrors Category.parent/CustomerGroup's
own PROTECT choices).
"""

from django.db import models


class PromotionProductTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="product_targets")
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "product"], name="unique_promotion_product_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["product"])]


class PromotionVariantTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="variant_targets")
    variant = models.ForeignKey("products.ProductVariant", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "variant"], name="unique_promotion_variant_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["variant"])]


class PromotionCategoryTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="category_targets")
    category = models.ForeignKey("products.Category", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "category"], name="unique_promotion_category_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["category"])]


class PromotionBrandTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="brand_targets")
    brand = models.ForeignKey("products.Brand", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "brand"], name="unique_promotion_brand_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["brand"])]


class PromotionCustomerTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="customer_targets")
    customer = models.ForeignKey("customers.Customer", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "customer"], name="unique_promotion_customer_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["customer"])]


class PromotionCustomerGroupTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="customer_group_targets")
    customer_group = models.ForeignKey("customers.CustomerGroup", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "customer_group"], name="unique_promotion_customer_group_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["customer_group"])]


class PromotionBranchTarget(models.Model):
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="branch_targets")
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="promotion_targets")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["promotion", "branch"], name="unique_promotion_branch_target")]
        indexes = [models.Index(fields=["promotion"]), models.Index(fields=["branch"])]
