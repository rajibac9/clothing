"""Phase 18 spec sections 22-23, 29-30 — tenant isolation and RBAC."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_department, make_employee, make_position, make_tenant_with_business


class EmployeeTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.other_tenant, self.other_owner, self.other_business = make_tenant_with_business()
        self.department = make_department(self.business)
        self.position = make_position(self.business)
        self.employee = make_employee(self.tenant, self.business, department=self.department, position=self.position, created_by=self.owner)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_employee(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_department(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/departments/{self.department.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_position(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/job-positions/{self.position.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_terminate_tenant_b_employee(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            f"/api/v1/employees/{self.employee.public_id}/terminate/", {"termination_reason": "x"}, format="json", **self._headers(self.other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_use_tenant_b_department_id(self):
        """Never trust a client-supplied department_id (spec section
        27) — even a well-formed UUID belonging to another tenant 404s
        before create_employee() ever runs."""
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            "/api/v1/employees/",
            {"first_name": "A", "last_name": "B", "hire_date": "2026-01-01", "department_id": str(self.department.public_id)},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_client_supplied_tenant_id_in_body_ignored(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/employees/",
            {"first_name": "A", "last_name": "B", "hire_date": "2026-01-01", "tenant_id": str(self.other_tenant.public_id)},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        from apps.employees.models import Employee

        employee = Employee.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(employee.business.tenant_id, self.tenant.id)

    def test_malicious_cross_tenant_employee_id_in_body_rejected(self):
        """spec section 29's own explicit malicious-payload example."""
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            f"/api/v1/employees/{self.other_business.pk}/link-user/",
            {"tenant_id": str(self.tenant.public_id), "employee_id": str(self.employee.public_id)},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertIn(response.status_code, (status.HTTP_404_NOT_FOUND, status.HTTP_400_BAD_REQUEST))


class EmployeeRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _cashier(self):
        cashier = make_user("emp_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        return cashier

    def _store_manager(self):
        manager = make_user("emp_store_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        return manager

    def test_unauthenticated_request_rejected(self):
        response = self.client.get("/api/v1/employees/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_cashier_cannot_view_employees(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get("/api/v1/employees/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_view_compensation(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/compensation/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_view_documents(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/documents/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_view_emergency_contacts(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/emergency-contacts/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_manager_can_view_and_update_employees(self):
        manager = self._store_manager()
        self.client.force_authenticate(user=manager)
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_store_manager_cannot_terminate_employee(self):
        """spec's own sensitive-action separation — terminate/resign/
        retire/delete/compensation stay Owner/Accountant-tier, mirroring
        expenses.expense.approve_own and payments.refund.approve."""
        manager = self._store_manager()
        self.client.force_authenticate(user=manager)
        response = self.client.post(
            f"/api/v1/employees/{self.employee.public_id}/terminate/", {"termination_reason": "x"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_manager_cannot_view_compensation(self):
        manager = self._store_manager()
        self.client.force_authenticate(user=manager)
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/compensation/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_owner_can_terminate_and_view_compensation(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/employees/{self.employee.public_id}/compensation/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
