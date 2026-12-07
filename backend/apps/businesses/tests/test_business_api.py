"""Phase 05 spec section 45 — BUSINESS TESTS (1-8)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.businesses.models import BusinessProfile
from apps.roles.tests.factories import add_member, make_tenant, make_user

from .factories import make_business, make_tenant_with_owner_and_business


class BusinessProfileAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()

    def test_1_authorized_user_can_view_business(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/business/", HTTP_X_TENANT_ID=str(self.tenant.public_id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["tenant"]["name"], self.tenant.name)

    def test_2_authorized_user_can_update_business(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/v1/business/", {"website": "https://abc-fashion.example"}, format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.business.refresh_from_db()
        self.assertEqual(self.business.website, "https://abc-fashion.example")

    def test_3_unauthorized_user_cannot_update_business(self):
        employee = make_user("biz_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.patch(
            "/api/v1/business/", {"website": "https://hacked.example"}, format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_4_tenant_a_user_cannot_access_tenant_b_business(self):
        tenant_b, owner_b, business_b = make_tenant_with_owner_and_business()
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/business/", HTTP_X_TENANT_ID=str(tenant_b.public_id))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_5_client_cannot_change_tenant_ownership(self):
        """The write serializer has no `tenant` field at all — supplying
        one is simply ignored, never trusted."""
        self.client.force_authenticate(user=self.owner)
        other_tenant = make_tenant()
        response = self.client.patch(
            "/api/v1/business/",
            {"tenant": str(other_tenant.public_id), "website": "https://still-mine.example"},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.business.refresh_from_db()
        self.assertEqual(self.business.tenant_id, self.tenant.id)

    def test_6_business_profile_uniqueness(self):
        with self.assertRaises(Exception):
            make_business(tenant=self.tenant)
        self.assertEqual(BusinessProfile.objects.filter(tenant=self.tenant).count(), 1)

    def test_6b_cannot_create_a_second_profile_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post("/api/v1/business/", {}, format="json", HTTP_X_TENANT_ID=str(self.tenant.public_id))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_7_invalid_currency_is_rejected_on_the_owning_tenant(self):
        """Currency lives on Tenant (Phase 02), not duplicated onto
        BusinessProfile — see apps/businesses/models.py's module
        docstring. Validation is exercised there, not here."""
        from apps.tenants.models import Tenant

        tenant = Tenant(name="Bad Currency Co", slug="bad-currency-co", currency="not-a-code")
        with self.assertRaises(Exception):
            tenant.full_clean()

    def test_8_invalid_timezone_is_rejected_on_the_owning_tenant(self):
        from apps.tenants.models import Tenant

        tenant = Tenant(name="Bad TZ Co", slug="bad-tz-co-2", timezone="Nowhere/Imaginary")
        with self.assertRaises(Exception):
            tenant.full_clean()

    def test_create_requires_tenant_context(self):
        user = make_user("biz_no_context")
        tenant = make_tenant(owner=user)
        add_member(tenant, user, role_codes=["STORE_OWNER"])
        self.client.force_authenticate(user=user)
        response = self.client.post("/api/v1/business/", {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_response_never_exposes_internal_tenant_pk(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/business/", HTTP_X_TENANT_ID=str(self.tenant.public_id))
        self.assertEqual(response.data["data"]["tenant"]["id"], str(self.tenant.public_id))
