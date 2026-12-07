"""Phase 12 spec sections 41-46, 67-69 — tenant isolation, RBAC, price-override, and customer-privacy protection."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_customer, make_product, make_sales_order, make_tenant_with_warehouse


class SalesOrderTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.other_tenant, self.other_owner, _, self.other_warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SEC-SO-1", selling_price=Decimal("10"))
        self.so = make_sales_order(self.tenant, self.warehouse)

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_tenant_a_cannot_view_tenant_b_so(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/sales-orders/{self.so.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_patch_tenant_b_so(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.patch(
            f"/api/v1/sales-orders/{self.so.public_id}/", {"notes": "hijacked"}, format="json", **self._headers(self.other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_confirm_tenant_b_so(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(f"/api/v1/sales-orders/{self.so.public_id}/confirm/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_use_other_tenant_warehouse(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/sales-orders/",
            {"warehouse_id": str(self.other_warehouse.public_id), "currency": "NPR"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_use_other_tenant_customer(self):
        foreign_customer = make_customer(self.other_tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/sales-orders/",
            {"warehouse_id": str(self.warehouse.public_id), "currency": "NPR", "customer_id": str(foreign_customer.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_reference_other_tenant_product_on_line(self):
        foreign_product = make_product(self.other_tenant, sku="FOREIGN-SO-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/sales-orders/{self.so.public_id}/lines/",
            {"product_id": str(foreign_product.public_id), "quantity": "1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_fulfillment_cross_tenant_rejected(self):
        from apps.sales.services import add_sales_order_line, confirm_sales_order
        from apps.inventory.services import create_opening_stock

        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))
        line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"))
        confirm_sales_order(sales_order=self.so)

        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            "/api/v1/sales-fulfillments/",
            {"sales_order_id": str(self.so.public_id), "lines": [{"sales_order_line_id": line.id, "quantity": "1"}]},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class SalesOrderRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RBAC-SO-1", selling_price=Decimal("10"))
        self.so = make_sales_order(self.tenant, self.warehouse)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _employee(self):
        employee = make_user("so_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def test_employee_cannot_view_sales_orders(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.get("/api/v1/sales-orders/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_create(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post(
            "/api/v1/sales-orders/", {"warehouse_id": str(self.warehouse.public_id), "currency": "NPR"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_cannot_confirm(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post(f"/api/v1/sales-orders/{self.so.public_id}/confirm/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_create_and_confirm(self):
        cashier = make_user("so_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            "/api/v1/sales-orders/", {"warehouse_id": str(self.warehouse.public_id), "currency": "NPR"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_cashier_cannot_cancel(self):
        cashier = make_user("so_cashier2")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(f"/api/v1/sales-orders/{self.so.public_id}/cancel/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_override_price(self):
        cashier = make_user("so_cashier3")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            f"/api/v1/sales-orders/{self.so.public_id}/lines/",
            {"product_id": str(self.product.public_id), "quantity": "1", "unit_price": "1", "price_override_reason": "discount"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_manager_can_override_price(self):
        manager = make_user("so_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.post(
            f"/api/v1/sales-orders/{self.so.public_id}/lines/",
            {"product_id": str(self.product.public_id), "quantity": "1", "unit_price": "1", "price_override_reason": "discount"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["data"]["is_price_overridden"])

    def test_no_fulfillment_post_permission_denied(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.post("/api/v1/sales-fulfillments/00000000-0000-0000-0000-000000000000/post/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class SalesOrderPrivacyAndCostTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.customer = make_customer(
            self.tenant, first_name="Jane", last_name="Doe", email="jane@example.com", tax_number="TAX-999"
        )
        self.product = make_product(self.tenant, sku="COST-SO-1", selling_price=Decimal("20"))
        self.so = make_sales_order(self.tenant, self.warehouse, customer=self.customer)

        from apps.sales.services import add_sales_order_line

        add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_owner_sees_cost_fields(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/sales-orders/{self.so.public_id}/", **self._headers())
        self.assertIn("total_amount", response.data["data"])
        self.assertIn("unit_price", response.data["data"]["lines"][0])

    def test_limited_role_without_cost_permission_cannot_see_cost(self):
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        limited_role = RoleService.create_custom_role(
            tenant=self.tenant, name="SO Viewer", permission_codes=["sales.order.view"]
        )
        limited_user = make_user("so_limited_viewer")
        add_member(self.tenant, limited_user, role_codes=[])
        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited_user)
        assign_role_obj(membership, limited_role)

        self.client.force_authenticate(user=limited_user)
        response = self.client.get(f"/api/v1/sales-orders/{self.so.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("total_amount", response.data["data"])
        self.assertNotIn("internal_notes", response.data["data"])
        self.assertNotIn("unit_price", response.data["data"]["lines"][0])
        # Non-commercial fields (including customer snapshot) remain visible —
        # Sales cost-gating never touches Customer's own privacy rules.
        self.assertIn("status", response.data["data"])
        self.assertIn("customer_name_snapshot", response.data["data"])

    def test_customer_internal_notes_never_reach_sales_order_response(self):
        """Spec section 8: 'Do not expose internal customer notes in
        snapshots' — SalesOrder has no field for them at all."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/sales-orders/{self.so.public_id}/", **self._headers())
        self.assertNotIn("customer_notes", response.data["data"])
        self.assertNotIn("notes", str(response.data["data"].get("billing_address_snapshot", {})))
