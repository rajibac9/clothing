"""
ProductImage — URL-referenced by default (Phase 06 spec section 33),
consistent with Tenant.logo/Category.image/Brand.logo. Phase 23
(apps.documents) adds the OPTIONAL `file` FK below: a real uploaded,
validated, checksummed image managed by this project's own storage
abstraction, for a tenant that uploads through the ERP rather than
pasting an externally-hosted URL. Both paths coexist permanently — never
a migration that forces every existing `image_url` row onto the new
system (Development Rule 101). Exactly one of `image_url`/`file` is set,
enforced below; `image_url()` (the property) always returns "whichever
one is actually in use" so every existing caller (serializers,
`ProductSerializer.primary_image`, ...) keeps working unchanged whether
the image is a legacy URL or a newly uploaded `File`.
"""

from django.db import models

from .choices import ImageRole


class ProductImage(models.Model):
    product = models.ForeignKey("products.Product", on_delete=models.CASCADE, related_name="images")
    image_url = models.URLField(blank=True, help_text="Set when this image is an externally-hosted URL — blank when `file` is set instead.")
    file = models.ForeignKey(
        "documents.File", null=True, blank=True, on_delete=models.PROTECT, related_name="product_images",
        help_text="Set when this image was uploaded through the ERP (Phase 23) — blank when `image_url` is set instead.",
    )
    alt_text = models.CharField(max_length=255, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_primary = models.BooleanField(default=False)
    role = models.CharField(max_length=10, choices=ImageRole.choices, default=ImageRole.PHOTO)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["product"], condition=models.Q(is_primary=True), name="unique_primary_image_per_product"
            ),
            models.UniqueConstraint(
                fields=["product", "role"],
                condition=models.Q(role__in=ImageRole.single_roles()),
                name="unique_single_role_image_per_product",
            ),
            models.CheckConstraint(
                condition=(models.Q(image_url__gt="", file__isnull=True) | models.Q(image_url="", file__isnull=False)),
                name="product_image_exactly_one_source",
            ),
        ]
        indexes = [models.Index(fields=["product"]), models.Index(fields=["file"])]

    def __str__(self):
        return f"Image for {self.product} (#{self.sort_order})"

    @property
    def resolved_url(self):
        """The one field a serializer should read (spec section 34 — never
        an internal filesystem path): the legacy external URL as-is, or
        the uploaded `File`'s own PUBLIC url — see `apps.documents.
        selectors.public_url_for`."""
        if self.image_url:
            return self.image_url
        if self.file_id:
            from apps.documents.selectors import public_url_for

            return public_url_for(self.file)
        return ""
