"""
Phase 03 spec section 28-31, 49: authentication must identify the user
without ever short-circuiting Phase 02's tenant-membership authorization.
"""

from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from apps.tenants.services import TenantService

from .factories import make_user

PASSWORD = "Str0ng-Erp-Passw0rd!"


class TenantIntegrationTests(APITestCase):
    def setUp(self):
        cache.clear()  # login (called via _access_token_for()) is throttled — see test_registration.py's setUp
        self.user_a = make_user("tenant_int_a", password=PASSWORD)
        self.user_b = make_user("tenant_int_b", password=PASSWORD)
        self.tenant_a = TenantService.create_tenant(name="ABC Fashion Auth", owner=self.user_a)
        self.tenant_b = TenantService.create_tenant(name="XYZ Electronics Auth", owner=self.user_b)

    def _access_token_for(self, user):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": user.email, "password": PASSWORD}, format="json"
        )
        return response.data["data"]["access"]

    def test_login_identifies_the_user_but_grants_no_tenant_by_itself(self):
        """Logging in alone (no X-Tenant-ID) must not resolve any tenant context."""
        access = self._access_token_for(self.user_a)
        response = self.client.get("/api/v1/tenants/current/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_jwt_authenticated_user_sees_only_their_own_tenants(self):
        access = self._access_token_for(self.user_a)
        response = self.client.get("/api/v1/tenants/", HTTP_AUTHORIZATION=f"Bearer {access}")
        names = {t["name"] for t in response.data["results"]}
        self.assertIn("ABC Fashion Auth", names)
        self.assertNotIn("XYZ Electronics Auth", names)

    def test_jwt_authenticated_user_cannot_access_a_foreign_tenant(self):
        access = self._access_token_for(self.user_a)
        response = self.client.get(
            f"/api/v1/tenants/{self.tenant_b.public_id}/", HTTP_AUTHORIZATION=f"Bearer {access}"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_gain_tenant_access_by_supplying_a_foreign_tenant_id_header(self):
        """The exact scenario Phase 03 spec section 59 warns about: being
        logged in must never let a client-supplied tenant_id substitute
        for real membership."""
        access = self._access_token_for(self.user_a)
        response = self.client.get(
            "/api/v1/tenants/current/",
            HTTP_AUTHORIZATION=f"Bearer {access}",
            HTTP_X_TENANT_ID=str(self.tenant_b.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_valid_tenant_context_still_works_end_to_end_with_jwt(self):
        access = self._access_token_for(self.user_a)
        response = self.client.get(
            "/api/v1/tenants/current/",
            HTTP_AUTHORIZATION=f"Bearer {access}",
            HTTP_X_TENANT_ID=str(self.tenant_a.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["tenant"]["name"], "ABC Fashion Auth")

    def test_user_with_multiple_tenants_sees_all_of_them(self):
        from apps.tenants.models import MembershipRole

        TenantService.add_member(tenant=self.tenant_b, user=self.user_a, role=MembershipRole.MEMBER)
        access = self._access_token_for(self.user_a)
        response = self.client.get("/api/v1/tenants/", HTTP_AUTHORIZATION=f"Bearer {access}")
        names = {t["name"] for t in response.data["results"]}
        self.assertEqual(names, {"ABC Fashion Auth", "XYZ Electronics Auth"})
