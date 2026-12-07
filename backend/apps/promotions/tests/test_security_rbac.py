"""Phase 19 spec sections 55-56 — RBAC, including the explicit "a cashier
must not be able to create/edit/override a promotion" requirement."""

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class PromotionRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _create_payload(self, **overrides):
        payload = {
            "name": "RBAC Promo", "promotion_type": "percentage_discount", "percentage": "10",
            "currency": "NPR", "start_at": timezone.now().isoformat(),
        }
        payload.update(overrides)
        return payload

    def test_cashier_cannot_create_promotion(self):
        cashier = make_user("cashier1")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post("/api/v1/promotions/", self._create_payload(), format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_view_promotions(self):
        cashier = make_user("cashier2")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.get("/api/v1/promotions/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_cashier_cannot_use_override(self):
        cashier = make_user("cashier3")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        from apps.roles.engine import has_permission

        self.assertFalse(has_permission(cashier, self.tenant, "promotions.promotion.override"))

    def test_store_manager_can_create_and_activate_but_not_override(self):
        manager = make_user("manager1")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        create_response = self.client.post("/api/v1/promotions/", self._create_payload(), format="json", **self._headers())
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)

        promo_id = create_response.data["data"]["id"]
        activate_response = self.client.post(f"/api/v1/promotions/{promo_id}/activate/", format="json", **self._headers())
        self.assertEqual(activate_response.status_code, status.HTTP_200_OK)

        from apps.roles.engine import has_permission

        self.assertFalse(has_permission(manager, self.tenant, "promotions.promotion.override"))

    def test_store_owner_has_override_permission(self):
        from apps.roles.engine import has_permission

        self.assertTrue(has_permission(self.owner, self.tenant, "promotions.promotion.override"))

    def test_accountant_has_usage_view_but_not_promotion_create(self):
        accountant = make_user("accountant1")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        self.client.force_authenticate(user=accountant)
        create_response = self.client.post("/api/v1/promotions/", self._create_payload(), format="json", **self._headers())
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)

        usage_response = self.client.get("/api/v1/promotion-usages/", **self._headers())
        self.assertEqual(usage_response.status_code, status.HTTP_200_OK)

    def test_unauthenticated_request_rejected(self):
        response = self.client.get("/api/v1/promotions/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
