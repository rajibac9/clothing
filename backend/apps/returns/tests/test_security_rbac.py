"""Phase 15 — tenant isolation and RBAC across the return lifecycle."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_fulfilled_sales_order, make_product, make_tenant_with_warehouse, system_damaged_reason


class ReturnTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.other_tenant, self.other_owner, _, _ = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SEC-RET-1")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("3"), unit_price=Decimal("10"), actor=self.owner)

        from apps.returns.services import create_sales_return

        self.sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_return(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/returns/{self.sales_return.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_submit_tenant_b_return(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(f"/api/v1/returns/{self.sales_return.public_id}/submit/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class ReturnRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SEC-RET-2")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("3"), unit_price=Decimal("10"), actor=self.owner)
        self.so_line = self.sales_order.lines.first()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _cashier(self):
        cashier = make_user("returns_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        return cashier

    def _employee(self):
        employee = make_user("returns_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def _sales_manager(self):
        manager = make_user("returns_sales_manager")
        add_member(self.tenant, manager, role_codes=["SALES_MANAGER"])
        return manager

    def test_cashier_can_create_and_submit_a_return(self):
        cashier = self._cashier()
        self.client.force_authenticate(user=cashier)
        create_response = self.client.post(
            "/api/v1/returns/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        return_id = create_response.data["data"]["id"]
        self.client.post(
            f"/api/v1/returns/{return_id}/lines/",
            {"sales_order_line_id": self.so_line.id, "reason_id": str(system_damaged_reason().public_id), "quantity": "1"},
            format="json",
            **self._headers(),
        )
        submit_response = self.client.post(f"/api/v1/returns/{return_id}/submit/", format="json", **self._headers())
        self.assertEqual(submit_response.status_code, status.HTTP_200_OK, submit_response.data)

    def test_cashier_cannot_approve_a_return(self):
        from apps.returns.services import create_sales_return

        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(f"/api/v1/returns/{sales_return.public_id}/approve/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_receive_a_return(self):
        from apps.returns.services import create_sales_return

        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(f"/api/v1/returns/{sales_return.public_id}/receive/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_view_returns(self):
        from apps.returns.services import create_sales_return

        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        self.client.force_authenticate(user=self._employee())
        response = self.client.get(f"/api/v1/returns/{sales_return.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_sales_manager_can_approve_and_complete(self):
        from apps.returns.services import add_return_line, create_sales_return, submit_return

        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("1"))
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)

        manager = self._sales_manager()
        self.client.force_authenticate(user=manager)
        response = self.client.post(f"/api/v1/returns/{sales_return.public_id}/approve/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
