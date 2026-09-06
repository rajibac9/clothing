from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.models import Role

from .factories import add_member, make_tenant, make_user


def _roles_url(tenant, membership):
    return f"/api/v1/tenants/{tenant.public_id}/members/{membership.pk}/roles/"


class RoleAssignmentAPITests(APITestCase):
    def setUp(self):
        self.owner = make_user("assign_owner")
        self.tenant = make_tenant(owner=self.owner)
        self.owner_membership = add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])
        self.employee = make_user("assign_employee")
        self.employee_membership = add_member(self.tenant, self.employee)

    def test_owner_can_assign_a_role_to_an_employee(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            _roles_url(self.tenant, self.employee_membership),
            {"action": "assign", "role_code": "CASHIER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertIn("CASHIER", response.data["data"]["roles"])

    def test_owner_can_remove_a_role(self):
        self.client.force_authenticate(user=self.owner)
        self.client.patch(
            _roles_url(self.tenant, self.employee_membership),
            {"action": "assign", "role_code": "CASHIER"},
            format="json",
        )
        response = self.client.patch(
            _roles_url(self.tenant, self.employee_membership),
            {"action": "remove", "role_code": "CASHIER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("CASHIER", response.data["data"]["roles"])

    def test_employee_without_assignment_permission_cannot_assign_roles(self):
        self.client.force_authenticate(user=self.employee)
        response = self.client.patch(
            _roles_url(self.tenant, self.employee_membership),
            {"action": "assign", "role_code": "CASHIER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unknown_role_code_returns_404(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            _roles_url(self.tenant, self.employee_membership),
            {"action": "assign", "role_code": "NOT_A_ROLE"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_assign_a_role_using_another_tenants_membership_id(self):
        other_owner = make_user("assign_other_owner")
        other_tenant = make_tenant(owner=other_owner)
        other_membership = add_member(other_tenant, other_owner, role_codes=["STORE_OWNER"])

        # owner (Tenant A) tries to touch a membership that belongs to Tenant B
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            _roles_url(self.tenant, other_membership),
            {"action": "assign", "role_code": "CASHIER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class SuperAdminRoleEscalationTests(APITestCase):
    def setUp(self):
        self.owner = make_user("superadmin_escalation_owner")
        self.tenant = make_tenant(owner=self.owner)
        self.owner_membership = add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])

    def test_super_admin_role_cannot_be_assigned_through_the_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            _roles_url(self.tenant, self.owner_membership),
            {"action": "assign", "role_code": "SUPER_ADMIN"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(self.owner_membership.roles.filter(code="SUPER_ADMIN").exists())


class OwnerProtectionTests(APITestCase):
    def setUp(self):
        self.owner = make_user("protect_owner")
        self.tenant = make_tenant(owner=self.owner)
        self.owner_membership = add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])

    def test_cannot_remove_the_tenants_only_active_store_owner(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            _roles_url(self.tenant, self.owner_membership),
            {"action": "remove", "role_code": "STORE_OWNER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(self.owner_membership.roles.filter(code="STORE_OWNER").exists())

    def test_can_remove_store_owner_when_another_owner_exists(self):
        second_owner = make_user("protect_second_owner")
        second_membership = add_member(self.tenant, second_owner, role_codes=["STORE_OWNER"])

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            _roles_url(self.tenant, second_membership),
            {"action": "remove", "role_code": "STORE_OWNER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_non_owner_with_assignment_permission_cannot_grant_store_owner(self):
        """A tenant might one day grant 'roles.assignment.manage' to a
        Store Manager without giving them Store Owner itself — even then,
        granting the Owner role specifically stays owner-only."""
        manager = make_user("protect_manager")
        manager_membership = add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        # Manually extend STORE_MANAGER's permissions for this one test to
        # include assignment management, without touching the seeded catalog.
        assignment_perm = Role.objects.get(code="STORE_MANAGER", tenant__isnull=True)
        from apps.roles.models import Permission

        assignment_perm.permissions.add(Permission.objects.get(code="roles.assignment.manage"))

        self.client.force_authenticate(user=manager)
        target = add_member(self.tenant, make_user("protect_target"))
        response = self.client.patch(
            _roles_url(self.tenant, target),
            {"action": "assign", "role_code": "STORE_OWNER"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # cleanup so this doesn't leak into other tests via the shared seeded row
        assignment_perm.permissions.remove(Permission.objects.get(code="roles.assignment.manage"))
