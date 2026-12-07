"""Phase 06 spec section 71 — MEDIA TESTS (42-46)."""

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_product, make_tenant_with_owner


class ProductMediaAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="MEDIA-001")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _images_url(self):
        return f"/api/v1/products/{self.product.public_id}/images/"

    def _add_image(self, url):
        """POST is a single-object action response, so SuccessEnvelopeMixin
        wraps it under "data" — this helper returns just the image dict."""
        response = self.client.post(self._images_url(), {"image_url": url}, format="json", **self._headers())
        return response, response.data.get("data") if isinstance(response.data, dict) else None

    def test_42_add_product_image(self):
        self.client.force_authenticate(user=self.owner)
        response, image = self._add_image("https://cdn.example/img1.jpg")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(image["is_primary"], "the first image should become primary automatically")

    def test_43_multiple_images_supported(self):
        self.client.force_authenticate(user=self.owner)
        self._add_image("https://cdn.example/1.jpg")
        self._add_image("https://cdn.example/2.jpg")
        # GET returns a plain list (not paginated), so it's untouched by
        # the envelope mixin — see common/mixins.py.
        response = self.client.get(self._images_url(), **self._headers())
        self.assertEqual(len(response.data), 2)

    def test_44_primary_image_works(self):
        self.client.force_authenticate(user=self.owner)
        _, first = self._add_image("https://cdn.example/1.jpg")
        _, second = self._add_image("https://cdn.example/2.jpg")
        self.assertTrue(first["is_primary"])
        self.assertFalse(second["is_primary"])

        response = self.client.post(f"{self._images_url()}{second['id']}/set-primary/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(response.data["data"]["is_primary"])

    def test_45_only_one_primary_image_exists(self):
        self.client.force_authenticate(user=self.owner)
        self._add_image("https://cdn.example/1.jpg")
        _, second = self._add_image("https://cdn.example/2.jpg")
        self.client.post(f"{self._images_url()}{second['id']}/set-primary/", **self._headers())

        from apps.products.models import ProductImage

        self.assertEqual(ProductImage.objects.filter(product=self.product, is_primary=True).count(), 1)

    def test_46_changing_primary_image_is_atomic(self):
        """No DB state where zero or two images are primary at once."""
        self.client.force_authenticate(user=self.owner)
        self._add_image("https://cdn.example/1.jpg")
        self._add_image("https://cdn.example/2.jpg")
        _, third = self._add_image("https://cdn.example/3.jpg")

        self.client.post(f"{self._images_url()}{third['id']}/set-primary/", **self._headers())

        from apps.products.models import ProductImage

        primaries = list(ProductImage.objects.filter(product=self.product, is_primary=True))
        self.assertEqual(len(primaries), 1)
        self.assertEqual(primaries[0].pk, third["id"])

    def test_remove_image(self):
        self.client.force_authenticate(user=self.owner)
        _, image = self._add_image("https://cdn.example/1.jpg")
        response = self.client.delete(f"{self._images_url()}{image['id']}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_media_management_requires_permission(self):
        from apps.roles.tests.factories import add_member

        from .factories import make_user

        cashier = make_user("media_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            self._images_url(), {"image_url": "https://cdn.example/1.jpg"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
