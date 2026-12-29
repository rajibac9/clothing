import importlib
from io import BytesIO

from django.apps import apps
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APITestCase

from apps.products.models import Product, ProductImage
from apps.settings.tests.factories import make_tenant_with_business

from .factories import make_product, make_tenant_with_owner


def png():
    data = BytesIO()
    Image.new("RGB", (8, 8)).save(data, "PNG")
    return SimpleUploadedFile("a.png", data.getvalue(), content_type="image/png")


class ImageRoleTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, _business = make_tenant_with_business()
        self.product = make_product(self.tenant)
        self.client.force_authenticate(self.owner)
        self.url = f"/api/v1/products/{self.product.public_id}/images/"
        self.headers = {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def upload(self, **fields):
        return self.client.post(f"{self.url}upload/", {"file": png(), **fields}, format="multipart", **self.headers)

    def patch(self, image_id, body, url=None):
        return self.client.patch(f"{url or self.url}{image_id}/", body, format="json", **self.headers)

    def test_a_photo_is_plain_unless_told_otherwise(self):
        self.assertEqual(self.upload().data["data"]["role"], "photo")
        self.assertEqual(self.upload(role="front", alt_text="Red", sort_order="2").data["data"]["role"], "front")
        by_url = self.client.post(self.url, {"image_url": "https://x.test/a.png", "role": "detail"}, format="json", **self.headers)
        self.assertEqual(by_url.data["data"]["role"], "detail")

    def test_only_one_front_but_many_close_ups(self):
        self.upload(role="front")
        self.assertEqual(self.upload(role="front").status_code, 400)
        self.assertEqual([self.upload(role="detail").status_code for _ in range(2)], [201, 201])

    def test_a_caption_and_role_can_be_corrected(self):
        front, other = self.upload(role="front").data["data"]["id"], self.upload().data["data"]["id"]
        self.assertEqual(self.patch(other, {"role": "front"}).status_code, 400)
        fixed = self.patch(front, {"role": "back", "alt_text": "Red, back", "sort_order": 4}).data["data"]
        self.assertEqual((fixed["role"], fixed["alt_text"], fixed["sort_order"]), ("back", "Red, back", 4))
        self.assertEqual(self.patch(other, {"role": "front"}).status_code, 200)
        self.assertEqual(self.patch(other, {"role": "front"}).status_code, 200)  # saying it again is fine

    def test_bad_values_are_a_400(self):
        image = self.upload().data["data"]["id"]
        for body in ({"role": "sideways"}, {"sort_order": -1}, {"alt_text": "x" * 256}):
            self.assertEqual(self.patch(image, body).status_code, 400)
        self.assertEqual(self.upload(sort_order="abc").status_code, 400)

    def test_another_products_photo_is_not_found(self):
        image = self.upload().data["data"]["id"]
        other = make_product(self.tenant, name="Other")
        self.assertEqual(self.patch(image, {"alt_text": "x"}, url=f"/api/v1/products/{other.public_id}/images/").status_code, 404)

    def test_the_backfill_reads_captions_and_marks_prices_final(self):
        make = lambda alt, **f: ProductImage.objects.create(product=self.product, image_url="https://x.test/a.png", alt_text=alt, **f)  # noqa: E731
        first, second = make("Cutout: Red", sort_order=1), make("cutout: Red too", sort_order=2)
        back, detail, small, plain = make("cutout-back: Red"), make("detail: Collar"), make("cutout-small: Red"), make("Red jacket")
        Product.objects.update(tax_inclusive=False)
        importlib.import_module("apps.products.migrations.0006_backfill_image_roles_and_tax_inclusive").forwards(apps, None)
        roles = [ProductImage.objects.get(pk=i.pk).role for i in (first, second, back, detail, small, plain)]
        self.assertEqual(roles, ["front", "photo", "back", "detail", "photo", "photo"])
        self.assertTrue(Product.objects.get().tax_inclusive)


class FinalPriceTests(APITestCase):
    def test_a_new_product_is_priced_with_vat_inside(self):
        tenant, owner = make_tenant_with_owner()
        self.client.force_authenticate(owner)
        response = self.client.post("/api/v1/products/", {"name": "Tee", "sku": "T1", "selling_price": "100"}, format="json", HTTP_X_TENANT_ID=str(tenant.public_id))
        self.assertTrue(response.data["data"]["tax_inclusive"])
