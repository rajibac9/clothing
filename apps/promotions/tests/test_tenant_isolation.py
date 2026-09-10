"""Phase 19 spec section 57 — tenant isolation, including the spec's own
malicious cross-tenant payload pattern (mirrored from Phase 18)."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_product, make_promotion, make_tenant_with_business


class PromotionTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.other_tenant, self.other_owner, self.other_business = make_tenant_with_business()
        self.promotion = make_promotion(self.tenant, self.business)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_promotion(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/promotions/{self.promotion.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_activate_tenant_b_promotion(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(f"/api/v1/promotions/{self.promotion.public_id}/activate/", format="json", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_promotion_not_in_tenant_b_list(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get("/api/v1/promotions/", **self._headers(self.other_tenant))
        ids = [row["id"] for row in response.data["results"]]
        self.assertNotIn(str(self.promotion.public_id), ids)

    def test_cross_tenant_product_target_rejected_via_api(self):
        other_product = make_product(self.other_tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/promotions/{self.promotion.public_id}/products/",
            {"product_id": str(other_product.public_id)},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_malicious_business_id_in_create_payload_ignored(self):
        """spec section 57's own explicit malicious-payload pattern:
        supplying another tenant's business/promotion id inside the JSON
        body must never let a request reach across tenants — the actual
        business is ALWAYS resolved server-side from the tenant header,
        never trusted from the body (Development Rule 12)."""
        from django.utils import timezone

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/promotions/",
            {
                "name": "Malicious",
                "promotion_type": "percentage_discount",
                "percentage": "10",
                "currency": "NPR",
                "start_at": timezone.now().isoformat(),
                "business_id": self.other_business.pk,
                "tenant_id": str(self.other_tenant.public_id),
            },
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        from apps.promotions.models import Promotion

        created = Promotion.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(created.business_id, self.business.id)

    def test_validate_endpoint_rejects_cross_tenant_product(self):
        other_product = make_product(self.other_tenant, selling_price=Decimal("100"))
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/promotions/validate/",
            {"lines": [{"product_id": str(other_product.public_id), "quantity": "1"}], "currency": "NPR"},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
