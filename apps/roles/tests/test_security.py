"""
Phase 04 spec section 59 — the exact numbered security scenarios — plus
section 61 (Super Admin) and a section 62 tenant-isolation regression
check exercised through an RBAC-gated endpoint.
"""

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import add_member, make_superuser, make_tenant, make_user


class RBACSecurityScenarioTests(APITestCase):
    def setUp(self):
        self.owner = make_user("sec_owner")
        self.tenant_a = make_tenant(name="ABC Fashion RBAC", owner=self.owner)
        self.tenant_b = make_tenant(name="XYZ Electronics RBAC")
        self.owner_membership_a = add_member(self.tenant_a, self.owner, role_codes=["STORE_OWNER"])

        self.cashier = make_user("sec_cashier")
        self.cashier_membership_a = add_member(self.tenant_a, self.cashier, role_codes=["CASHIER"])

    def test_scenario_1_cashier_cannot_delete_products(self):
        """User A: Tenant A, Cashier. Attempts products.product.delete -> DENIED."""
        from apps.roles.engine import has_permission

        self.assertFalse(has_permission(self.cashier, self.tenant_a, "products.product.delete"))

    def test_scenario_2_store_owner_can_create_products(self):
        """User A: Tenant A, Store Owner. Attempts products.product.create -> ALLOWED."""
        from apps.roles.engine import has_permission

        self.assertTrue(has_permission(self.owner, self.tenant_a, "products.product.create"))

    def test_scenario_3_cashier_cannot_switch_to_a_foreign_tenant(self):
        """User A: Tenant A, Cashier. Changes request to tenant_id = Tenant B -> DENIED."""
        self.client.force_authenticate(user=self.cashier)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant_b.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        # Also true through an RBAC-gated endpoint (creating a role) —
        # RBAC must never widen what tenant isolation already blocks.
        response = self.client.post(
            "/api/v1/roles/",
            {"name": "Should Not Exist", "permission_codes": []},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant_b.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_scenario_4_user_cannot_assign_themselves_store_owner(self):
        """User A: Tenant A. Attempts to assign themselves STORE_OWNER -> DENIED."""
        url = f"/api/v1/tenants/{self.tenant_a.public_id}/members/{self.cashier_membership_a.pk}/roles/"
        self.client.force_authenticate(user=self.cashier)
        response = self.client.patch(url, {"action": "assign", "role_code": "STORE_OWNER"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(self.cashier_membership_a.roles.filter(code="STORE_OWNER").exists())

    def test_scenario_5_tenant_a_user_cannot_edit_tenant_bs_role(self):
        """Tenant A user attempts to edit Tenant B's role -> DENIED."""
        from apps.roles.services import RoleService

        b_owner = make_user("sec_b_owner")
        add_member(self.tenant_b, b_owner, role_codes=["STORE_OWNER"])
        tenant_b_role = RoleService.create_custom_role(tenant=self.tenant_b, name="B Only Role", permission_codes=[])

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/roles/{tenant_b_role.pk}/",
            {"name": "Hijacked"},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant_a.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_scenario_6_tenant_owner_cannot_grant_platform_permission(self):
        """Tenant owner attempts to grant a platform-level permission -> DENIED."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/roles/",
            {"name": "Platform Grab", "permission_codes": ["platform.tenant.manage"]},
            format="json",
            HTTP_X_TENANT_ID=str(self.tenant_a.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_scenario_7_inactive_role_is_not_effective(self):
        """An inactive role assigned to a user grants no permissions."""
        from apps.roles.engine import has_permission
        from apps.roles.models import Role

        role = Role.objects.get(code="CASHIER", tenant__isnull=True)
        role.is_active = False
        role.save(update_fields=["is_active"])
        try:
            self.assertFalse(has_permission(self.cashier, self.tenant_a, "pos.sale.create"))
        finally:
            role.is_active = True
            role.save(update_fields=["is_active"])

    def test_scenario_8_suspended_membership_denied_even_with_a_role(self):
        """A suspended membership grants no access, regardless of its roles."""
        from apps.tenants.models import MembershipStatus

        self.cashier_membership_a.status = MembershipStatus.SUSPENDED
        self.cashier_membership_a.save(update_fields=["status"])

        self.client.force_authenticate(user=self.cashier)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant_a.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class SuperAdminScenarioTests(APITestCase):
    def setUp(self):
        self.owner = make_user("superadmin_scenario_owner")
        self.tenant = make_tenant(owner=self.owner)
        add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])
        self.admin = make_superuser()

    def test_super_admin_can_perform_platform_authorized_operations(self):
        from apps.roles.engine import has_permission

        self.assertTrue(has_permission(self.admin, self.tenant, "platform.tenant.manage"))

    def test_tenant_owner_cannot_perform_platform_operations(self):
        from apps.roles.engine import has_permission

        self.assertFalse(has_permission(self.owner, self.tenant, "platform.tenant.manage"))

    def test_tenant_owner_cannot_become_super_admin_by_self_assignment(self):
        owner_membership = self.tenant.memberships.get(user=self.owner)
        url = f"/api/v1/tenants/{self.tenant.public_id}/members/{owner_membership.pk}/roles/"
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(url, {"action": "assign", "role_code": "SUPER_ADMIN"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.owner.refresh_from_db()
        self.assertFalse(self.owner.is_superuser)
