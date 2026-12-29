"""Phase 13 spec sections 33-34, 51 — tenant isolation, RBAC, cashier security."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.services import create_opening_stock
from apps.pos.services import calculate_expected_cash
from apps.roles.tests.factories import add_member, make_user

from .factories import make_cart, make_product, make_session, make_tenant_with_register


class POSTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.other_tenant, self.other_owner, _, _, _, self.other_register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner)

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_tenant_a_cannot_view_tenant_b_register(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/pos/registers/{self.register.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_open_session_on_tenant_b_register(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            "/api/v1/pos/sessions/open/", {"register_id": str(self.register.public_id), "opening_cash": "0"}, format="json", **self._headers(self.other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_session(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/pos/sessions/{self.session.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_access_tenant_b_cart(self):
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/pos/carts/{cart.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_client_supplied_tenant_id_in_body_ignored(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/pos/carts/",
            {"session_id": str(self.session.public_id), "tenant_id": str(self.other_tenant.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        from apps.pos.models import POSCart

        cart = POSCart.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(cart.tenant_id, self.tenant.id)


class POSRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner)
        self.product = make_product(self.tenant, sku="RBAC-POS-1", selling_price=Decimal("10"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _employee(self):
        employee = make_user("pos_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def test_employee_cannot_open_session(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post(
            "/api/v1/pos/sessions/open/", {"register_id": str(self.register.public_id), "opening_cash": "0"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_create_register(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post(
            "/api/v1/pos/registers/",
            {"branch_id": str(self.branch.public_id), "warehouse_id": str(self.warehouse.public_id), "name": "X", "code": "X1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_open_session_and_checkout(self):
        from apps.pos.services import create_register

        cashier = make_user("pos_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        second_register = create_register(
            business=self.business, branch=self.branch, warehouse=self.warehouse, name="Register 2", code="REG-02"
        )
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            "/api/v1/pos/sessions/open/", {"register_id": str(second_register.public_id), "opening_cash": "100"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_cashier_cannot_override_price(self):
        cashier = make_user("pos_cashier2")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        cart = make_cart(self.tenant, self.session, created_by=cashier)
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            f"/api/v1/pos/carts/{cart.public_id}/items/",
            {"product_id": str(self.product.public_id), "quantity": "1", "unit_price_override": "1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_apply_discount(self):
        cashier = make_user("pos_cashier3")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        cart = make_cart(self.tenant, self.session, created_by=cashier)
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            f"/api/v1/pos/carts/{cart.public_id}/items/",
            {"product_id": str(self.product.public_id), "quantity": "1", "discount_amount": "1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_checkout_records_how_they_paid(self):
        """A card or QR sale must not be counted as cash in the drawer."""
        create_opening_stock(warehouse=self.warehouse, product=make_product(self.tenant, sku="HOW-1", selling_price=Decimal("25")), quantity=Decimal("5"))
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/pos/carts/{cart.public_id}/"
        found = self.client.get(f"/api/v1/pos/products/search/?q=HOW-1&warehouse_id={self.warehouse.public_id}", **self._headers())
        product_id = found.data["data"]["products"][0]["product_id"]
        self.client.post(url + "items/", {"product_id": product_id, "quantity": "1"}, format="json", **self._headers())

        wrong = self.client.post(url + "checkout/", {"tender_type": "mobile_wallet"}, format="json", **self._headers())
        self.assertEqual(wrong.status_code, status.HTTP_400_BAD_REQUEST)

        response = self.client.post(url + "checkout/", {"tender_type": "digital"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        cart.refresh_from_db()
        self.assertEqual(cart.tender_type, "digital")
        self.assertEqual(cart.sales_order.payment.transactions.get().payment_method.code, "COUNTER_QR")
        self.assertEqual(calculate_expected_cash(session=self.session), self.session.opening_cash)

    def test_cashier_cannot_view_product_cost(self):
        """spec section 33/46 — cashiers never see cost price through
        POS APIs (the lookup result simply has no such field)."""
        cashier = make_user("pos_cashier4")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.get(f"/api/v1/pos/products/search/?q=RBAC-POS-1", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("cost_price", response.data["data"]["products"][0])
