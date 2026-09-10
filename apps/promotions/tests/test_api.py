from decimal import Decimal

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_product, make_tenant_with_business


class PromotionAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _create_promotion(self, **overrides):
        payload = {
            "name": "API Promo",
            "promotion_type": "percentage_discount",
            "percentage": "10",
            "currency": "NPR",
            "start_at": timezone.now().isoformat(),
        }
        payload.update(overrides)
        return self.client.post("/api/v1/promotions/", payload, format="json", **self._headers())

    def test_create_promotion_via_api(self):
        response = self._create_promotion()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["status"], "draft")
        self.assertEqual(response.data["data"]["percentage"], "10.00")

    def test_activate_pause_archive_lifecycle_via_api(self):
        promo_id = self._create_promotion().data["data"]["id"]
        activate = self.client.post(f"/api/v1/promotions/{promo_id}/activate/", format="json", **self._headers())
        self.assertEqual(activate.status_code, status.HTTP_200_OK)
        self.assertEqual(activate.data["data"]["status"], "active")

        pause = self.client.post(f"/api/v1/promotions/{promo_id}/pause/", format="json", **self._headers())
        self.assertEqual(pause.data["data"]["status"], "paused")

        archive = self.client.post(f"/api/v1/promotions/{promo_id}/archive/", format="json", **self._headers())
        self.assertEqual(archive.data["data"]["status"], "archived")

    def test_no_arbitrary_status_field_on_update(self):
        """No named PATCH-to-status field exists — lifecycle only moves
        through the dedicated actions (mirrors Phase 18's Employee API)."""
        promo_id = self._create_promotion().data["data"]["id"]
        response = self.client.patch(f"/api/v1/promotions/{promo_id}/", {"status": "active"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        get_response = self.client.get(f"/api/v1/promotions/{promo_id}/", **self._headers())
        self.assertEqual(get_response.data["data"]["status"], "draft")  # unaffected by the ignored "status" field

    def test_add_product_target_via_api(self):
        product = make_product(self.tenant)
        promo_id = self._create_promotion(target_scope="specific_products").data["data"]["id"]
        response = self.client.post(
            f"/api/v1/promotions/{promo_id}/products/", {"product_id": str(product.public_id)}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        list_response = self.client.get(f"/api/v1/promotions/{promo_id}/products/", **self._headers())
        self.assertEqual(list_response.data["count"], 1)

    def test_create_and_use_coupon_via_api(self):
        promo_id = self._create_promotion().data["data"]["id"]
        response = self.client.post(
            "/api/v1/coupons/", {"promotion_id": promo_id, "code": "WELCOME10"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["code"], "WELCOME10")

    def test_validate_endpoint_never_trusts_client_discount(self):
        product = make_product(self.tenant, selling_price=Decimal("100"))
        promo_id = self._create_promotion(percentage="20").data["data"]["id"]
        self.client.post(f"/api/v1/promotions/{promo_id}/activate/", format="json", **self._headers())

        response = self.client.post(
            "/api/v1/promotions/validate/",
            {
                "lines": [{"product_id": str(product.public_id), "quantity": "1", "discount": "999999"}],
                "currency": "NPR",
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["total_discount"], "20.0000")
        self.assertEqual(response.data["data"]["final_subtotal"], "80.0000")

    def test_validate_endpoint_with_no_promotions_returns_zero_discount(self):
        product = make_product(self.tenant, selling_price=Decimal("50"))
        response = self.client.post(
            "/api/v1/promotions/validate/",
            {"lines": [{"product_id": str(product.public_id), "quantity": "2"}], "currency": "NPR"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["total_discount"], "0")
