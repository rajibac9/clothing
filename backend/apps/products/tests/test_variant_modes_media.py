"""Phase 07 spec section 76 — PRODUCT MODES (32-35), MEDIA (36-39)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import ProductVariantImage
from apps.products.services import ProductService

from .factories import make_product, make_tenant_with_owner
from .variant_factories import make_variant, make_variant_attribute


class ProductModeTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def test_32_product_without_variants_remains_valid(self):
        product = make_product(self.tenant, sku="SIMPLE-1")
        self.assertFalse(product.variants.exists())

    def test_33_product_with_variants_works(self):
        product = make_product(self.tenant, sku="WITHVAR-1")
        color, options = make_variant_attribute(self.tenant, "Color33", ["Red", "Blue"])
        make_variant(product, sku="WITHVAR-1-A", attribute_pairs=[(color, options["Red"])])
        make_variant(product, sku="WITHVAR-1-B", attribute_pairs=[(color, options["Blue"])])
        self.assertEqual(product.variants.count(), 2)

    def test_34_product_inactive_makes_variant_effectively_inactive(self):
        product = make_product(self.tenant, sku="PARENT-INACTIVE", status="active")
        variant = make_variant(product, sku="CHILD-1", status="active")
        self.assertTrue(variant.is_effectively_active)

        ProductService.deactivate_product(product=product)
        variant.refresh_from_db()
        self.assertFalse(variant.is_effectively_active)

    def test_35_variant_inactive_makes_itself_unavailable(self):
        product = make_product(self.tenant, sku="PARENT-ACTIVE", status="active")
        variant = make_variant(product, sku="CHILD-2", status="active")
        self.assertTrue(variant.is_effectively_active)

        from apps.products.services import ProductVariantService

        ProductVariantService.deactivate_variant(variant=variant)
        self.assertFalse(variant.is_effectively_active)


class VariantMediaAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="MEDIA-BASE")
        self.variant = make_variant(self.product, sku="MEDIA-VAR-1")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _images_url(self):
        return f"/api/v1/variants/{self.variant.public_id}/images/"

    def _add_image(self, url):
        response = self.client.post(self._images_url(), {"image_url": url}, format="json", **self._headers())
        return response, response.data.get("data") if isinstance(response.data, dict) else None

    def test_36_variant_image_works(self):
        self.client.force_authenticate(user=self.owner)
        response, image = self._add_image("https://cdn.example/blk-m.jpg")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(image["is_primary"])

    def test_37_multiple_variant_images_work(self):
        self.client.force_authenticate(user=self.owner)
        self._add_image("https://cdn.example/1.jpg")
        self._add_image("https://cdn.example/2.jpg")
        response = self.client.get(self._images_url(), **self._headers())
        self.assertEqual(len(response.data), 2)

    def test_38_only_one_primary_variant_image_exists(self):
        self.client.force_authenticate(user=self.owner)
        self._add_image("https://cdn.example/1.jpg")
        _, second = self._add_image("https://cdn.example/2.jpg")
        self.client.post(f"{self._images_url()}{second['id']}/set-primary/", **self._headers())
        self.assertEqual(ProductVariantImage.objects.filter(variant=self.variant, is_primary=True).count(), 1)

    def test_39_product_images_available_when_variant_has_none(self):
        """The variant has no images of its own; the product's own
        images remain independently accessible via the product endpoint
        — no copying occurs either direction."""
        self.client.force_authenticate(user=self.owner)
        product_images_response = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/",
            {"image_url": "https://cdn.example/product-level.jpg"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(product_images_response.status_code, status.HTTP_201_CREATED)

        variant_images_response = self.client.get(self._images_url(), **self._headers())
        self.assertEqual(variant_images_response.data, [])
