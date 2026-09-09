"""Phase 11 spec sections 15, 22, 26-27, 35, 46-48, 58-60 — tenant isolation, RBAC, and privacy."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_customer, make_customer_address, make_customer_group, make_tenant_with_owner


class CustomerTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.other_tenant, self.other_owner = make_tenant_with_owner()
        self.customer = make_customer(self.tenant)

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_tenant_a_cannot_list_tenant_b_customers(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get("/api/v1/customers/", **self._headers(self.other_tenant))
        ids = [row["id"] for row in response.data["results"]]
        self.assertNotIn(str(self.customer.public_id), ids)

    def test_tenant_a_cannot_retrieve_tenant_b_customer(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/customers/{self.customer.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_patch_tenant_b_customer(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.patch(
            f"/api/v1/customers/{self.customer.public_id}/", {"phone": "hijacked"}, format="json", **self._headers(self.other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_delete_tenant_b_customer(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.delete(f"/api/v1/customers/{self.customer.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_activate_tenant_b_customer(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(f"/api/v1/customers/{self.customer.public_id}/activate/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_assign_other_tenant_group(self):
        foreign_group = make_customer_group(self.other_tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/customers/",
            {"customer_type": "individual", "first_name": "X", "customer_group_id": str(foreign_group.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_access_other_tenant_address(self):
        address = make_customer_address(self.customer)
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/customer-addresses/{address.pk}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_malicious_tenant_id_in_body_is_ignored(self):
        """A client-supplied tenant_id in the payload must never
        override the authenticated X-Tenant-ID context (spec section 46)."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/customers/",
            {"customer_type": "individual", "first_name": "Sneaky", "tenant_id": str(self.other_tenant.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        from apps.customers.models import Customer

        created = Customer.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(created.tenant_id, self.tenant.id)


class CustomerRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.customer = make_customer(self.tenant)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _employee(self):
        employee = make_user("cust_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def test_employee_can_view_but_not_create(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.get("/api/v1/customers/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        response = self.client.post("/api/v1/customers/", {"customer_type": "individual", "first_name": "X"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_update(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.patch(f"/api/v1/customers/{self.customer.public_id}/", {"phone": "1"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_archive(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.delete(f"/api/v1/customers/{self.customer.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_no_group_create_permission_denied(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post("/api/v1/customer-groups/", {"name": "VIP", "code": "VIP"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_no_address_update_permission_denied(self):
        address = make_customer_address(self.customer)
        self.client.force_authenticate(user=self._employee())
        response = self.client.patch(f"/api/v1/customer-addresses/{address.pk}/", {"city": "X"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_create_walk_in_customer(self):
        cashier = make_user("cust_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            "/api/v1/customers/", {"customer_type": "individual", "first_name": "Walk", "last_name": "In"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)


class CustomerPrivacyTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.customer = make_customer(
            self.tenant,
            first_name="Jane",
            last_name="Doe",
            email="jane@example.com",
            phone="12345",
            date_of_birth="1990-01-01",
            tax_number="TAX-999",
            registration_number="REG-999",
            notes="Difficult customer, watch closely.",
        )

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_owner_sees_sensitive_fields_on_detail(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/customers/{self.customer.public_id}/", **self._headers())
        data = response.data["data"]
        self.assertEqual(data["tax_number"], "TAX-999")
        self.assertEqual(data["notes"], "Difficult customer, watch closely.")
        self.assertEqual(data["date_of_birth"], "1990-01-01")

    def test_list_response_omits_sensitive_fields_even_for_owner(self):
        """Spec section 35: list responses stay lean regardless of
        permission — dob/tax_number/notes/full addresses are simply not
        part of the list shape at all."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/customers/", **self._headers())
        row = response.data["results"][0]
        for field in ("date_of_birth", "tax_number", "registration_number", "notes"):
            self.assertNotIn(field, row)
        # But the spec's own "safe" list fields ARE present.
        for field in ("customer_number", "display_name", "customer_type", "email", "phone", "status"):
            self.assertIn(field, row)

    def test_limited_role_without_notes_permission_cannot_see_sensitive_detail_fields(self):
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        limited_role = RoleService.create_custom_role(
            tenant=self.tenant, name="Limited Customer Viewer", permission_codes=["customers.customer.view"]
        )
        limited_user = make_user("cust_limited_viewer")
        add_member(self.tenant, limited_user, role_codes=[])
        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited_user)
        assign_role_obj(membership, limited_role)

        self.client.force_authenticate(user=limited_user)
        response = self.client.get(f"/api/v1/customers/{self.customer.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        for field in ("date_of_birth", "tax_number", "registration_number", "notes"):
            self.assertNotIn(field, data)
        # Non-sensitive fields remain visible.
        self.assertIn("email", data)
        self.assertIn("status", data)

    def test_limited_role_cannot_write_notes(self):
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        limited_role = RoleService.create_custom_role(
            tenant=self.tenant, name="Updater Without Notes", permission_codes=["customers.customer.view", "customers.customer.update"]
        )
        limited_user = make_user("cust_notes_blocked")
        add_member(self.tenant, limited_user, role_codes=[])
        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited_user)
        assign_role_obj(membership, limited_role)

        self.client.force_authenticate(user=limited_user)
        response = self.client.patch(
            f"/api/v1/customers/{self.customer.public_id}/", {"notes": "sneaky edit"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.notes, "Difficult customer, watch closely.")

    def test_limited_role_can_still_update_non_sensitive_fields(self):
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        limited_role = RoleService.create_custom_role(
            tenant=self.tenant, name="Updater Without Notes 2", permission_codes=["customers.customer.view", "customers.customer.update"]
        )
        limited_user = make_user("cust_notes_blocked2")
        add_member(self.tenant, limited_user, role_codes=[])
        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited_user)
        assign_role_obj(membership, limited_role)

        self.client.force_authenticate(user=limited_user)
        response = self.client.patch(
            f"/api/v1/customers/{self.customer.public_id}/", {"phone": "999-999"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
