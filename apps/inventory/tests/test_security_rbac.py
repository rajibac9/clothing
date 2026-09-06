"""Phase 08 spec sections 4, 29-30, 46, 52 — tenant isolation, RBAC
enforcement, and cost-data protection across every inventory endpoint."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.services import create_opening_stock
from apps.roles.tests.factories import add_member, make_user

from .factories import make_product, make_tenant_with_warehouse, make_warehouse


class InventoryTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.other_tenant, self.other_owner, self.other_business, self.other_warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SEC-1")
        self.other_product = make_product(self.other_tenant, sku="SEC-OTHER-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))
        create_opening_stock(warehouse=self.other_warehouse, product=self.other_product, quantity=Decimal("10"))

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_cannot_receive_stock_into_foreign_warehouse(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/receive/",
            {"warehouse_id": str(self.other_warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "5"},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_reference_foreign_product_in_own_warehouse(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/receive/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.other_product.public_id), "quantity": "5"},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_transfer_between_tenants(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/transfers/",
            {
                "source_warehouse_id": str(self.warehouse.public_id),
                "destination_warehouse_id": str(self.other_warehouse.public_id),
                "lines": [{"product_id": str(self.product.public_id), "quantity": "1"}],
            },
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_movements_are_tenant_scoped(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/inventory/movements/", **self._headers(self.tenant))
        skus = {row["sku"] for row in response.data["results"]}
        self.assertIn("SEC-1", skus)
        self.assertNotIn("SEC-OTHER-1", skus)


class InventoryRBACTests(APITestCase):
    """A tenant member with no inventory permissions (baseline EMPLOYEE
    role) must be denied every state-changing inventory action."""

    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RBAC-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))

        self.unprivileged_user = make_user("inv_unprivileged")
        add_member(self.tenant, self.unprivileged_user, role_codes=["EMPLOYEE"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_unprivileged_user_cannot_receive_stock(self):
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.post(
            "/api/v1/inventory/receive/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "5"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unprivileged_user_cannot_adjust_stock(self):
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.post(
            "/api/v1/inventory/adjust/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "product_id": str(self.product.public_id),
                "direction": "out",
                "quantity": "1",
                "reason": "test",
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unprivileged_user_cannot_create_transfer(self):
        other_warehouse = make_warehouse(self.business, name="RBAC WH 2", code="RBACWH2")
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.post(
            "/api/v1/inventory/transfers/",
            {
                "source_warehouse_id": str(self.warehouse.public_id),
                "destination_warehouse_id": str(other_warehouse.public_id),
                "lines": [{"product_id": str(self.product.public_id), "quantity": "1"}],
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unprivileged_user_cannot_reserve_stock(self):
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.post(
            "/api/v1/inventory/reservations/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unprivileged_user_cannot_create_stock_count(self):
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.post(
            "/api/v1/inventory/counts/",
            {"warehouse_id": str(self.warehouse.public_id), "items": [{"product_id": str(self.product.public_id)}]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unprivileged_user_cannot_manage_settings(self):
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.patch(
            "/api/v1/inventory/settings/", {"default_allow_negative_stock": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unprivileged_user_cannot_view_balances(self):
        """EMPLOYEE's baseline grants no inventory permissions at all in
        this project's seeded catalog — view is denied too, which is the
        correct least-privilege default; this test documents that
        explicitly rather than assuming otherwise."""
        self.client.force_authenticate(user=self.unprivileged_user)
        response = self.client.get("/api/v1/inventory/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_inventory_manager_can_receive_and_adjust(self):
        manager = make_user("inv_manager")
        add_member(self.tenant, manager, role_codes=["INVENTORY_MANAGER"])
        self.client.force_authenticate(user=manager)

        receive_response = self.client.post(
            "/api/v1/inventory/receive/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "5"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(receive_response.status_code, status.HTTP_201_CREATED)

        adjust_response = self.client.post(
            "/api/v1/inventory/adjust/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "product_id": str(self.product.public_id),
                "direction": "out",
                "quantity": "1",
                "reason": "damaged",
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(adjust_response.status_code, status.HTTP_201_CREATED)
