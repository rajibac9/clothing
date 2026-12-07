"""Phase 14 spec sections 35-36, 52 — tenant isolation and RBAC, including
the explicit "Cashier can create/process a payment but never approve a
refund" requirement."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_product, make_sales_order_with_total, make_tenant_with_warehouse, system_cash_method


class PaymentTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.other_tenant, self.other_owner, _, _ = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SEC-1")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("40"))
        from apps.payments.services import get_or_create_payment

        self.payment = get_or_create_payment(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_payment(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/payments/{self.payment.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_process_tenant_b_payment(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            f"/api/v1/payments/{self.payment.public_id}/process/",
            {"payment_method_id": str(system_cash_method().public_id), "amount": "40"},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_client_supplied_tenant_id_in_body_ignored(self):
        self.client.force_authenticate(user=self.owner)
        product = make_product(self.tenant, sku="SEC-2")
        sales_order = make_sales_order_with_total(self.tenant, self.warehouse, product, quantity=Decimal("1"), unit_price=Decimal("10"))
        response = self.client.post(
            "/api/v1/payments/",
            {"sales_order_id": str(sales_order.public_id), "tenant_id": str(self.other_tenant.public_id)},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        from apps.payments.models import Payment

        payment = Payment.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(payment.tenant_id, self.tenant.id)


class PaymentRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SEC-3")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("60"))
        from apps.payments.services import get_or_create_payment

        self.payment = get_or_create_payment(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _cashier(self):
        cashier = make_user("payments_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        return cashier

    def _employee(self):
        employee = make_user("payments_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def test_cashier_can_process_a_payment(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(
            f"/api/v1/payments/{self.payment.public_id}/process/",
            {"payment_method_id": str(system_cash_method().public_id), "amount": "60"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_cashier_cannot_approve_a_refund(self):
        """Phase 14 spec section 36's explicit requirement."""
        cashier = self._cashier()
        self.client.force_authenticate(user=cashier)
        process_response = self.client.post(
            f"/api/v1/payments/{self.payment.public_id}/process/",
            {"payment_method_id": str(system_cash_method().public_id), "amount": "60"},
            format="json",
            **self._headers(),
        )
        transaction_id = process_response.data["data"]["id"]
        response = self.client.post(
            f"/api/v1/payments/{self.payment.public_id}/refund/",
            {"transaction_id": transaction_id, "amount": "60"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_manage_payment_methods(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(
            "/api/v1/payments/methods/", {"name": "X", "code": "X1", "method_type": "other"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_view_payments(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.get(f"/api/v1/payments/{self.payment.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_accountant_can_approve_a_refund(self):
        accountant = make_user("payments_accountant")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        self.client.force_authenticate(user=self.owner)
        process_response = self.client.post(
            f"/api/v1/payments/{self.payment.public_id}/process/",
            {"payment_method_id": str(system_cash_method().public_id), "amount": "60"},
            format="json",
            **self._headers(),
        )
        transaction_id = process_response.data["data"]["id"]
        self.client.force_authenticate(user=accountant)
        response = self.client.post(
            f"/api/v1/payments/{self.payment.public_id}/refund/",
            {"transaction_id": transaction_id, "amount": "60"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
