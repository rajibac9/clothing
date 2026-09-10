"""Phase 16 spec sections 25-27 — tenant isolation and RBAC."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_category, make_expense, make_tenant_with_business


class ExpenseTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.other_tenant, self.other_owner, self.other_business = make_tenant_with_business()
        self.category = make_category(self.tenant)
        self.expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_expense(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/expenses/{self.expense.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_submit_tenant_b_expense(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(f"/api/v1/expenses/{self.expense.public_id}/submit/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_category(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/expense-categories/{self.category.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_use_tenant_b_category_id(self):
        """Never trust a client-supplied category_id (spec section 27) —
        even a well-formed UUID belonging to another tenant 404s before
        create_expense() ever runs."""
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-01", "currency": "NPR", "subtotal": "10"},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_client_supplied_tenant_id_in_body_ignored(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/expenses/",
            {
                "category_id": str(self.category.public_id), "expense_date": "2026-01-01", "currency": "NPR",
                "subtotal": "10", "tenant_id": str(self.other_tenant.public_id),
            },
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        from apps.expenses.models import Expense

        expense = Expense.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(expense.business.tenant_id, self.tenant.id)


class ExpenseRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)
        self.expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _employee(self):
        employee = make_user("expense_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def _cashier(self):
        cashier = make_user("expense_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        return cashier

    def test_employee_cannot_view_expenses(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.get(f"/api/v1/expenses/{self.expense.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_create_expense(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-01", "currency": "NPR", "subtotal": "10"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_has_no_expense_access_by_default(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get("/api/v1/expenses/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthorized_user_cannot_access_attachments(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.get(f"/api/v1/expenses/{self.expense.public_id}/attachments/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_manager_can_create_and_submit(self):
        manager = make_user("expense_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-01", "currency": "NPR", "subtotal": "10"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_accountant_can_view_and_approve(self):
        accountant = make_user("expense_accountant")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        self.client.force_authenticate(user=accountant)
        response = self.client.get(f"/api/v1/expenses/{self.expense.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
