"""Functional API tests for the tenant CRUD endpoints — creation
authorization, update authorization, and the response shapes."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.tenants.models import MembershipRole, Tenant
from apps.tenants.services import TenantService

from .factories import make_superuser, make_user


class TenantCreateAPITests(APITestCase):
    def test_regular_user_cannot_create_a_tenant(self):
        user = make_user()
        self.client.force_authenticate(user=user)

        response = self.client.post("/api/v1/tenants/", {"name": "ABC Fashion"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Tenant.objects.filter(name="ABC Fashion").exists())

    def test_anonymous_cannot_create_a_tenant(self):
        response = self.client.post("/api/v1/tenants/", {"name": "ABC Fashion"}, format="json")
        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_superadmin_can_create_a_tenant_and_becomes_owner(self):
        admin = make_superuser()
        self.client.force_authenticate(user=admin)

        response = self.client.post("/api/v1/tenants/", {"name": "ABC Fashion"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        tenant = Tenant.objects.get(name="ABC Fashion")
        self.assertEqual(response.data["data"]["slug"], "abc-fashion")
        self.assertEqual(
            response.data["data"]["id"],
            str(tenant.public_id),
            "response should expose public_id under `id`, not the internal pk",
        )
        membership = tenant.memberships.get(user=admin)
        self.assertEqual(membership.role, MembershipRole.OWNER)

    def test_create_response_never_leaks_internal_primary_key(self):
        admin = make_superuser()
        self.client.force_authenticate(user=admin)
        response = self.client.post("/api/v1/tenants/", {"name": "XYZ Electronics"}, format="json")
        tenant = Tenant.objects.get(name="XYZ Electronics")
        self.assertEqual(response.data["data"]["id"], str(tenant.public_id))
        self.assertNotEqual(response.data["data"]["id"], str(tenant.pk))

    def test_status_and_slug_can_be_set_explicitly_by_superadmin(self):
        admin = make_superuser()
        self.client.force_authenticate(user=admin)
        response = self.client.post(
            "/api/v1/tenants/",
            {"name": "Custom Co", "slug": "custom-slug", "status": "active"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["slug"], "custom-slug")
        self.assertEqual(response.data["data"]["status"], "active")


class TenantListRetrieveAPITests(APITestCase):
    def setUp(self):
        self.owner = make_user()
        self.tenant = TenantService.create_tenant(name="ABC Fashion", owner=self.owner)

    def test_list_requires_authentication(self):
        response = self.client.get("/api/v1/tenants/")
        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_owner_sees_own_tenant_in_list(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/tenants/")
        names = [t["name"] for t in response.data["results"]]
        self.assertIn("ABC Fashion", names)

    def test_retrieve_by_public_id_succeeds_for_member(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/tenants/{self.tenant.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["name"], "ABC Fashion")


class TenantUpdateAPITests(APITestCase):
    def setUp(self):
        self.owner = make_user()
        self.tenant = TenantService.create_tenant(name="ABC Fashion", owner=self.owner)

    def test_owner_can_update_tenant(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/tenants/{self.tenant.public_id}/", {"phone": "9800000000"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.phone, "9800000000")

    def test_non_owner_member_cannot_update_tenant(self):
        member = make_user()
        TenantService.add_member(tenant=self.tenant, user=member, role=MembershipRole.MEMBER)
        self.client.force_authenticate(user=member)

        response = self.client.patch(
            f"/api/v1/tenants/{self.tenant.public_id}/", {"phone": "111"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_superadmin_can_update_any_tenant(self):
        admin = make_superuser()
        self.client.force_authenticate(user=admin)
        response = self.client.patch(
            f"/api/v1/tenants/{self.tenant.public_id}/", {"phone": "222"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_status_field_is_not_writable_via_update(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/tenants/{self.tenant.public_id}/", {"status": "active"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.status, "trial", "status must ignore client input on PATCH")

    def test_slug_is_not_writable_via_update(self):
        self.client.force_authenticate(user=self.owner)
        original_slug = self.tenant.slug
        response = self.client.patch(
            f"/api/v1/tenants/{self.tenant.public_id}/", {"slug": "hijacked-slug"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.slug, original_slug)

    def test_put_is_not_allowed(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.put(
            f"/api/v1/tenants/{self.tenant.public_id}/", {"name": "New Name"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_delete_is_not_allowed(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/tenants/{self.tenant.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
