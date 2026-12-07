"""Product image upload integration — spec sections 15-19, 56-57, 92."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.documents.models import File
from apps.products.services import ProductService
from apps.products.tests.factories import make_product
from apps.roles.tests.factories import add_member, make_user

from .factories import make_fake_image_upload, make_image_upload, make_tenant_with_business


class ProductImageUploadAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_upload_first_image_becomes_primary(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/upload/", {"file": make_image_upload()},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["data"]["is_primary"])
        self.assertTrue(response.data["data"]["image_url"].startswith("/media/"))

    def test_uploaded_image_creates_a_real_file_row(self):
        self.client.force_authenticate(user=self.owner)
        self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/upload/", {"file": make_image_upload()},
            format="multipart", **self._headers(),
        )
        self.assertEqual(File.objects.filter(tenant=self.tenant).count(), 1)

    def test_invalid_image_content_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/upload/", {"file": make_fake_image_upload()},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_legacy_url_based_upload_still_works_unchanged(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/", {"image_url": "https://cdn.example.com/x.jpg"},
            format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["image_url"], "https://cdn.example.com/x.jpg")

    def test_reordering_and_second_image_not_automatically_primary(self):
        self.client.force_authenticate(user=self.owner)
        first = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/upload/", {"file": make_image_upload()},
            format="multipart", **self._headers(),
        ).data["data"]
        second = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/upload/", {"file": make_image_upload(color="blue")},
            format="multipart", **self._headers(),
        ).data["data"]
        self.assertTrue(first["is_primary"])
        self.assertFalse(second["is_primary"])

        response = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/{second['id']}/set-primary/", **self._headers()
        )
        self.assertTrue(response.data["data"]["is_primary"])

    def test_deleting_image_soft_deletes_unreferenced_file(self):
        image = ProductService.add_image_file(product=self.product, uploaded_by=self.owner, uploaded_file=make_image_upload())
        file_id = image.file_id
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(
            f"/api/v1/products/{self.product.public_id}/images/{image.pk}/", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(File.objects.get(pk=file_id).status, "deleted")

    def test_cashier_cannot_upload_product_image(self):
        cashier = make_user("cashier_no_media")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            f"/api/v1/products/{self.product.public_id}/images/upload/", {"file": make_image_upload()},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_thumbnail_generation_for_uploaded_image(self):
        from apps.documents.services import generate_thumbnail

        image = ProductService.add_image_file(product=self.product, uploaded_by=self.owner, uploaded_file=make_image_upload(size=(500, 500)))
        thumbnail = generate_thumbnail(image.file)
        self.assertIsNotNone(thumbnail)
        self.assertLessEqual(thumbnail.width, 300)
        self.assertLessEqual(thumbnail.height, 300)
