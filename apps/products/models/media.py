"""
ProductImage — URL-referenced, not stored in Postgres (Phase 06 spec
section 33), consistent with Tenant.logo/Category.image/Brand.logo:
actual file upload (storage backend, content-type/size validation) is
still deferred to a future dedicated media-handling phase. `is_primary`
uniqueness uses the same partial-UniqueConstraint pattern Branch/
Warehouse used for `is_default` in Phase 05.
"""

from django.db import models


class ProductImage(models.Model):
    product = models.ForeignKey("products.Product", on_delete=models.CASCADE, related_name="images")
    image_url = models.URLField()
    alt_text = models.CharField(max_length=255, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_primary = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["product"], condition=models.Q(is_primary=True), name="unique_primary_image_per_product"
            ),
        ]
        indexes = [models.Index(fields=["product"])]

    def __str__(self):
        return f"Image for {self.product} (#{self.sort_order})"
