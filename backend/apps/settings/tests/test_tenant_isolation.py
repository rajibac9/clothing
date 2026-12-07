"""Mandatory tenant isolation — spec sections 7, 61, 87, 89."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.settings import services

from .factories import make_tenant_with_business


class TenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant_a, self.owner_a, self.business_a = make_tenant_with_business()
        self.tenant_b, self.owner_b, self.business_b = make_tenant_with_business()

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_business_settings_never_leak_across_tenants(self):
        services.update_business_profile(tenant=self.tenant_a, business=self.business_a, fields={"display_name": "Tenant A Only"}, actor=self.owner_a)

        self.client.force_authenticate(user=self.owner_b)
        response = self.client.get("/api/v1/settings/business/", **self._headers(self.tenant_b))
        self.assertNotEqual(response.data["data"]["display_name"], "Tenant A Only")

    def test_sales_settings_are_per_business(self):
        self.client.force_authenticate(user=self.owner_a)
        self.client.patch("/api/v1/settings/sales/", {"require_customer": True}, format="json", **self._headers(self.tenant_a))

        self.client.force_authenticate(user=self.owner_b)
        response = self.client.get("/api/v1/settings/sales/", **self._headers(self.tenant_b))
        self.assertFalse(response.data["data"]["require_customer"])

    def test_store_from_tenant_b_not_visible_to_tenant_a(self):
        store = services.create_store(business=self.business_b, name="B Store", domain="www.tenant-b-store.example")
        self.client.force_authenticate(user=self.owner_a)
        response = self.client.get("/api/v1/settings/ecommerce/stores/", **self._headers(self.tenant_a))
        self.assertEqual(len(response.data), 0)

        detail = self.client.get(f"/api/v1/settings/ecommerce/stores/{store.public_id}/", **self._headers(self.tenant_a))
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_default_customer_from_another_tenant_rejected(self):
        from apps.customers.tests.factories import make_customer

        other_customer = make_customer(self.tenant_b)
        self.client.force_authenticate(user=self.owner_a)
        response = self.client.patch(
            "/api/v1/settings/sales/", {"default_customer_id": str(other_customer.public_id)}, format="json", **self._headers(self.tenant_a)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_user_preferences_are_per_tenant_even_for_the_same_user(self):
        # The SAME user can belong to both tenants — their preference in
        # one must never leak into the other.
        from apps.roles.tests.factories import add_member

        shared_user = self.owner_a
        add_member(self.tenant_b, shared_user, role_codes=["STORE_MANAGER"])

        self.client.force_authenticate(user=shared_user)
        self.client.patch("/api/v1/settings/preferences/", {"theme": "dark"}, format="json", **self._headers(self.tenant_a))

        response = self.client.get("/api/v1/settings/preferences/", **self._headers(self.tenant_b))
        self.assertNotEqual(response.data["data"]["theme"], "dark")

    def test_numbering_prefix_is_per_tenant(self):
        services.set_document_prefix(tenant=self.tenant_a, business=self.business_a, document_type="sales_order", prefix="SALE", actor=self.owner_a)
        from apps.sales.services.numbering import next_sales_order_number

        self.assertTrue(next_sales_order_number(tenant=self.tenant_a).startswith("SALE-"))
        self.assertTrue(next_sales_order_number(tenant=self.tenant_b).startswith("SO-"))
