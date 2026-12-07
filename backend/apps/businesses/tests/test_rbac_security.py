"""
Phase 05 spec section 45 — RBAC TESTS (34-40) and SECURITY TESTS (41-47).
Exercised across all three new resources together since the scenarios
inherently span business/branch/warehouse.
"""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.tests.factories import make_branch
from apps.roles.tests.factories import add_member, make_user
from apps.warehouses.tests.factories import make_warehouse

from .factories import make_tenant_with_owner_and_business


class RBACEnforcementTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()
        self.branch = make_branch(self.business, code="KTM")
        self.warehouse = make_warehouse(self.business, code="MAIN")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_34_user_without_business_permission_is_denied(self):
        employee = make_user("rbac_biz_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.get("/api/v1/business/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_35_user_without_branch_permission_is_denied(self):
        employee = make_user("rbac_branch_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.get("/api/v1/branches/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_36_user_without_warehouse_permission_is_denied(self):
        employee = make_user("rbac_wh_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.get("/api/v1/warehouses/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_37_store_owner_can_perform_permitted_management_actions(self):
        self.client.force_authenticate(user=self.owner)
        for url in ("/api/v1/business/", "/api/v1/branches/", "/api/v1/warehouses/"):
            response = self.client.get(url, **self._headers())
            self.assertEqual(response.status_code, status.HTTP_200_OK, url)

    def test_38_cashier_cannot_modify_business_settings_unless_granted(self):
        cashier = make_user("rbac_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)

        # Cashier DOES get branch VIEW by default (spec section 9/28)...
        view_response = self.client.get("/api/v1/branches/", **self._headers())
        self.assertEqual(view_response.status_code, status.HTTP_200_OK)

        # ...but not business administration.
        update_response = self.client.patch(
            "/api/v1/business/", {"website": "https://nope.example"}, format="json", **self._headers()
        )
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_39_inventory_manager_gets_appropriate_warehouse_permissions(self):
        im = make_user("rbac_inventory_manager")
        add_member(self.tenant, im, role_codes=["INVENTORY_MANAGER"])
        self.client.force_authenticate(user=im)

        create_response = self.client.post(
            "/api/v1/warehouses/", {"name": "IM Warehouse", "code": "IMWH"}, format="json", **self._headers()
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)

        # But not business administration.
        business_response = self.client.patch(
            "/api/v1/business/", {"website": "https://nope.example"}, format="json", **self._headers()
        )
        self.assertEqual(business_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_40_permissions_are_enforced_server_side_not_by_role_name(self):
        """A role named 'EMPLOYEE' that happens to be granted a
        management permission must be ALLOWED — proves enforcement reads
        the permission set, not the role's name."""
        from apps.roles.models import Permission, Role

        employee_role = Role.objects.get(code="EMPLOYEE", tenant__isnull=True)
        employee_role.permissions.add(Permission.objects.get(code="branches.branch.create"))
        try:
            special_employee = make_user("rbac_special_employee")
            add_member(self.tenant, special_employee, role_codes=["EMPLOYEE"])
            self.client.force_authenticate(user=special_employee)
            response = self.client.post(
                "/api/v1/branches/", {"name": "Special", "code": "SPEC"}, format="json", **self._headers()
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        finally:
            employee_role.permissions.remove(Permission.objects.get(code="branches.branch.create"))


class Phase05SecurityTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()
        self.branch = make_branch(self.business, code="KTM")
        self.warehouse = make_warehouse(self.business, code="MAIN")

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_41_manipulating_tenant_id_fails(self):
        other_tenant, _o, _b = make_tenant_with_owner_and_business()
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/business/", **self._headers(other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_42_manipulating_business_id_fails(self):
        """There is no client-writable business/business_id field
        anywhere — the business is always request.tenant's own profile."""
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/branches/",
            {"name": "Injected", "code": "INJ", "business": other_business.pk, "business_id": other_business.pk},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        from apps.branches.models import Branch

        created = Branch.objects.get(code="INJ")
        self.assertEqual(created.business_id, self.business.id, "must belong to the caller's own business, not the injected one")

    def test_43_cross_tenant_branch_lookup_fails(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        other_branch = make_branch(other_business, code="OTHERB")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/branches/{other_branch.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_44_cross_tenant_warehouse_lookup_fails(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        other_wh = make_warehouse(other_business, code="OTHERWH2")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/warehouses/{other_wh.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_45_cross_business_branch_assignment_fails(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        foreign_branch = make_branch(other_business, code="FOREIGN3")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/warehouses/",
            {"name": "X", "code": "XX", "branch_id": str(foreign_branch.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_46_user_cannot_create_resources_in_another_tenant(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        # self.owner has no membership at all in other_tenant.
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/branches/", {"name": "Intruder", "code": "INTR"}, format="json", **self._headers(other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_47_cannot_improperly_modify_system_protected_structures(self):
        """A Store Owner cannot deactivate/re-default a branch belonging
        to a different tenant no matter what fields they send — the
        object is simply never in scope."""
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        other_branch = make_branch(other_business, code="PROTECTED")

        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/branches/{other_branch.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        other_branch.refresh_from_db()
        self.assertTrue(other_branch.is_active)
