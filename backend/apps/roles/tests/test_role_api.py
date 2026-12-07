from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.models import Role
from apps.roles.services import RoleService

from .factories import add_member, make_tenant, make_user


class PermissionListAPITests(APITestCase):
    def test_requires_authentication(self):
        response = self.client.get("/api/v1/permissions/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_authenticated_user_can_browse_the_catalog(self):
        user = make_user()
        self.client.force_authenticate(user=user)
        response = self.client.get("/api/v1/permissions/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {p["code"] for p in response.data}
        self.assertIn("products.product.view", codes)
        self.assertIn("platform.tenant.manage", codes, "read access to the catalog itself isn't restricted")

    def test_catalog_is_not_paginated(self):
        user = make_user()
        self.client.force_authenticate(user=user)
        response = self.client.get("/api/v1/permissions/")
        self.assertIsInstance(response.data, list)
        self.assertGreater(len(response.data), 50)


class RoleListAPITests(APITestCase):
    def setUp(self):
        self.owner = make_user("rolelist_owner")
        self.tenant = make_tenant(owner=self.owner)
        add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])

    def test_list_without_tenant_header_shows_system_roles_only(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/roles/")
        codes = {r["code"] for r in response.data["results"]}
        self.assertIn("CASHIER", codes)

    def test_list_with_tenant_header_also_shows_that_tenants_custom_roles(self):
        custom = RoleService.create_custom_role(
            tenant=self.tenant, name="Senior Cashier", permission_codes=["pos.sale.create"]
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/roles/", HTTP_X_TENANT_ID=str(self.tenant.public_id))
        codes = {r["code"] for r in response.data["results"]}
        self.assertIn(custom.code, codes)
        self.assertIn("CASHIER", codes)

    def test_another_tenants_custom_role_is_not_visible(self):
        other_tenant = make_tenant()
        RoleService.create_custom_role(tenant=other_tenant, name="Secret Role", permission_codes=[])

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/roles/", HTTP_X_TENANT_ID=str(self.tenant.public_id))
        names = {r["name"] for r in response.data["results"]}
        self.assertNotIn("Secret Role", names)


class RoleCreateAPITests(APITestCase):
    def setUp(self):
        self.owner = make_user("rolecreate_owner")
        self.tenant = make_tenant(owner=self.owner)
        add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])
        self.cashier = make_user("rolecreate_cashier")
        add_member(self.tenant, self.cashier, role_codes=["CASHIER"])

    def test_store_owner_can_create_a_custom_role(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/roles/",
            {"name": "Senior Cashier", "permission_codes": ["pos.sale.create", "returns.return.approve"]},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["name"], "Senior Cashier")
        self.assertIn("returns.return.approve", response.data["data"]["permission_codes"])

    def test_cashier_cannot_create_a_role(self):
        self.client.force_authenticate(user=self.cashier)
        response = self.client.post(
            "/api/v1/roles/",
            {"name": "Anything", "permission_codes": []},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_create_requires_tenant_context(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post("/api/v1/roles/", {"name": "No Tenant", "permission_codes": []}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cannot_grant_platform_permission_to_a_custom_role(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/roles/",
            {"name": "Sneaky Role", "permission_codes": ["platform.tenant.manage"]},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Role.objects.filter(name="Sneaky Role").exists())

    def test_unknown_permission_code_is_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/roles/",
            {"name": "Bad Role", "permission_codes": ["not.a.real_permission"]},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class RoleUpdateDeleteAPITests(APITestCase):
    def setUp(self):
        self.owner = make_user("roleupdate_owner")
        self.tenant = make_tenant(owner=self.owner)
        add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])
        self.role = RoleService.create_custom_role(
            tenant=self.tenant, name="Senior Cashier", permission_codes=["pos.sale.create"]
        )

    def test_owner_can_update_a_custom_role(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/roles/{self.role.pk}/",
            {"permission_codes": ["pos.sale.create", "pos.sale.void"]},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertIn("pos.sale.void", response.data["data"]["permission_codes"])

    def test_cannot_update_a_system_role(self):
        system_role = Role.objects.get(code="CASHIER", tenant__isnull=True)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/roles/{system_role.pk}/",
            {"name": "Hacked Cashier"},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_update_another_tenants_custom_role(self):
        other_owner = make_user("roleupdate_other_owner")
        other_tenant = make_tenant(owner=other_owner)
        add_member(other_tenant, other_owner, role_codes=["STORE_OWNER"])

        self.client.force_authenticate(user=other_owner)
        response = self.client.patch(
            f"/api/v1/roles/{self.role.pk}/",
            {"name": "Hijacked"},
            format="json",
            HTTP_X_TENANT_ID=str(other_tenant.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_delete_deactivates_rather_than_hard_deleting(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(
            f"/api/v1/roles/{self.role.pk}/", HTTP_X_TENANT_ID=str(self.tenant.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.role.refresh_from_db()
        self.assertFalse(self.role.is_active)

    def test_cannot_delete_a_role_with_active_assignments(self):
        cashier_user = make_user("roleupdate_cashier")
        membership = add_member(self.tenant, cashier_user)
        RoleService.assign_role(membership=membership, role=self.role, assigned_by=self.owner)

        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(
            f"/api/v1/roles/{self.role.pk}/", HTTP_X_TENANT_ID=str(self.tenant.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.role.refresh_from_db()
        self.assertTrue(self.role.is_active)

    def test_cannot_delete_a_system_role(self):
        system_role = Role.objects.get(code="EMPLOYEE", tenant__isnull=True)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(
            f"/api/v1/roles/{system_role.pk}/", HTTP_X_TENANT_ID=str(self.tenant.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
