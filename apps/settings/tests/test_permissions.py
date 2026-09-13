"""RBAC — spec sections 8, 88."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.engine import has_permission
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class SettingsRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_permission_matrix(self):
        expectations = {
            "STORE_OWNER": {"view": True, "update": True, "manage": True},
            "STORE_MANAGER": {"view": True, "update": True, "manage": False},
            "ACCOUNTANT": {"view": True, "update": True, "manage": False},
            "CASHIER": {"view": False, "update": False, "manage": False},
            "INVENTORY_MANAGER": {"view": False, "update": False, "manage": False},
            "EMPLOYEE": {"view": False, "update": False, "manage": False},
        }
        for role, expected in expectations.items():
            user = make_user(f"settings_rbac_{role.lower()}")
            add_member(self.tenant, user, role_codes=[role])
            for action, expect in expected.items():
                code = f"settings.setting.{action}"
                self.assertEqual(has_permission(user, self.tenant, code), expect, f"{role}/{code}")

    def test_cashier_cannot_view_settings_api(self):
        cashier = make_user("settings_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.get("/api/v1/settings/business/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_numbering_requires_manage_even_for_manager(self):
        manager = make_user("settings_mgr_numbering")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.get("/api/v1/settings/numbering/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_can_manage_numbering(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/v1/settings/numbering/", {"document_type": "sales_order", "prefix": "SALE"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_store_credential_requires_dedicated_permission(self):
        manager = make_user("settings_mgr_store_cred")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.assertFalse(has_permission(manager, self.tenant, "settings.store_credential.create"))
        self.assertTrue(has_permission(self.owner, self.tenant, "settings.store_credential.create"))

    def test_unauthenticated_denied(self):
        response = self.client.get("/api/v1/settings/business/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
