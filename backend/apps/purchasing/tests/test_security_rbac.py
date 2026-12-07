"""Phase 10 spec sections 37-39, 52-54 — tenant isolation, RBAC enforcement, and cost protection."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.purchasing.services import add_purchase_order_line, approve_purchase_order, send_purchase_order, submit_purchase_order
from apps.roles.tests.factories import add_member, make_user

from .factories import make_product, make_purchase_order, make_tenant_with_supplier_and_warehouse


class PurchaseOrderTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.other_tenant, self.other_owner, _, self.other_warehouse, self.other_supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="SEC-PO-1")
        self.po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("5"), unit_cost=Decimal("2"))

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_tenant_a_cannot_view_tenant_b_po(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/purchase-orders/{self.po.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_patch_tenant_b_po(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.patch(
            f"/api/v1/purchase-orders/{self.po.public_id}/", {"notes": "hijacked"}, format="json", **self._headers(self.other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_submit_tenant_b_po(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(f"/api/v1/purchase-orders/{self.po.public_id}/submit/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_use_other_tenant_supplier(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/purchase-orders/",
            {"supplier_id": str(self.other_supplier.public_id), "warehouse_id": str(self.warehouse.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_use_other_tenant_warehouse(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/purchase-orders/",
            {"supplier_id": str(self.supplier.public_id), "warehouse_id": str(self.other_warehouse.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_reference_other_tenant_product_on_line(self):
        foreign_product = make_product(self.other_tenant, sku="FOREIGN-PO-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/purchase-orders/{self.po.public_id}/lines/",
            {"product_id": str(foreign_product.public_id), "quantity": "1", "unit_cost": "1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_goods_receipt_cross_tenant_rejected(self):
        submit_purchase_order(purchase_order=self.po)
        approve_purchase_order(purchase_order=self.po)
        send_purchase_order(purchase_order=self.po)
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            "/api/v1/goods-receipts/",
            {"purchase_order_id": str(self.po.public_id), "lines": [{"purchase_order_line_id": self.po.lines.first().id, "quantity": "1"}]},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class PurchaseOrderRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="RBAC-PO-1")
        self.po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("5"), unit_cost=Decimal("2"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _cashier(self):
        cashier = make_user("po_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        return cashier

    def test_cashier_cannot_view_purchase_orders(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get("/api/v1/purchase-orders/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_create_purchase_order(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(
            "/api/v1/purchase-orders/",
            {"supplier_id": str(self.supplier.public_id), "warehouse_id": str(self.warehouse.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_submit(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(f"/api/v1/purchase-orders/{self.po.public_id}/submit/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_approve(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(f"/api/v1/purchase-orders/{self.po.public_id}/approve/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_cancel(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post(f"/api/v1/purchase-orders/{self.po.public_id}/cancel/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_create_receipt(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post("/api/v1/goods-receipts/", {"purchase_order_id": str(self.po.public_id), "lines": []}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_post_receipt(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.post("/api/v1/goods-receipts/00000000-0000-0000-0000-000000000000/post/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_inventory_manager_can_create_and_submit(self):
        manager = make_user("po_inv_manager")
        add_member(self.tenant, manager, role_codes=["INVENTORY_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.post(f"/api/v1/purchase-orders/{self.po.public_id}/submit/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)


class PurchaseOrderCostVisibilityTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="COST-PO-1")
        self.po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("5"), unit_cost=Decimal("2"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_owner_sees_cost_fields(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/purchase-orders/{self.po.public_id}/", **self._headers())
        self.assertIn("total_amount", response.data["data"])
        self.assertIn("unit_cost", response.data["data"]["lines"][0])

    def test_limited_role_without_cost_permission_cannot_see_cost(self):
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        limited_role = RoleService.create_custom_role(
            tenant=self.tenant, name="PO Viewer", permission_codes=["purchasing.purchase_order.view"]
        )
        limited_user = make_user("po_limited_viewer")
        add_member(self.tenant, limited_user, role_codes=[])
        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited_user)
        assign_role_obj(membership, limited_role)

        self.client.force_authenticate(user=limited_user)
        response = self.client.get(f"/api/v1/purchase-orders/{self.po.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("total_amount", response.data["data"])
        self.assertNotIn("internal_notes", response.data["data"])
        self.assertNotIn("unit_cost", response.data["data"]["lines"][0])
        # Non-commercial fields remain visible.
        self.assertIn("status", response.data["data"])
        self.assertIn("po_number", response.data["data"])
