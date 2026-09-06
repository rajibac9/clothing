"""Phase 08 spec sections 6-7, 25-26, 31-33, 46 — balance list/retrieve,
low-stock, filtering, pagination, and the settings PATCH."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.services import create_opening_stock, reserve_stock

from .factories import make_product, make_tenant_with_warehouse, make_variant, make_variant_attribute


class InventoryBalanceAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, name="Balance Product", sku="BAL-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_list_balances(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/inventory/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        row = response.data["results"][0]
        self.assertEqual(row["on_hand_quantity"], "100.0000")
        self.assertEqual(row["available_quantity"], "100.0000")
        self.assertEqual(row["sku"], "BAL-1")

    def test_retrieve_balance(self):
        self.client.force_authenticate(user=self.owner)
        list_response = self.client.get("/api/v1/inventory/", **self._headers())
        balance_id = list_response.data["results"][0]["id"]
        response = self.client.get(f"/api/v1/inventory/{balance_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["sku"], "BAL-1")

    def test_available_quantity_reflects_reservation(self):
        reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("30"))
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/inventory/", **self._headers())
        row = response.data["results"][0]
        self.assertEqual(row["on_hand_quantity"], "100.0000")
        self.assertEqual(row["reserved_quantity"], "30.0000")
        self.assertEqual(row["available_quantity"], "70.0000")

    def test_filter_by_sku(self):
        other = make_product(self.tenant, sku="BAL-OTHER")
        create_opening_stock(warehouse=self.warehouse, product=other, quantity=Decimal("5"))
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/inventory/?sku=BAL-1", **self._headers())
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["sku"], "BAL-1")

    def test_filter_by_warehouse(self):
        other_warehouse = make_warehouse_for_business(self.business)
        create_opening_stock(warehouse=other_warehouse, product=make_product(self.tenant, sku="BAL-2"), quantity=Decimal("5"))
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/inventory/?warehouse={self.warehouse.public_id}", **self._headers())
        self.assertEqual(response.data["count"], 1)

    def test_low_stock_endpoint(self):
        low_product = make_product(self.tenant, sku="BAL-LOW")
        _, low_balance = create_opening_stock(warehouse=self.warehouse, product=low_product, quantity=Decimal("2"))
        low_balance.reorder_level = Decimal("10")
        low_balance.save(update_fields=["reorder_level"])

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/inventory/low-stock/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        skus = {row["sku"] for row in response.data["results"]}
        self.assertIn("BAL-LOW", skus)
        self.assertNotIn("BAL-1", skus)  # 100 on hand, reorder_level 0 -> not low

    def test_settings_patch_updates_reorder_level(self):
        self.client.force_authenticate(user=self.owner)
        list_response = self.client.get("/api/v1/inventory/", **self._headers())
        balance_id = list_response.data["results"][0]["id"]

        response = self.client.patch(
            f"/api/v1/inventory/{balance_id}/settings/",
            {"reorder_level": "15", "allow_negative_stock": True},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["reorder_level"], "15.0000")
        self.assertTrue(response.data["data"]["allow_negative_stock"])

    def test_settings_patch_cannot_set_on_hand_quantity(self):
        """Direct balance manipulation is never possible — on_hand_quantity
        isn't even a field InventoryBalanceSettingsSerializer accepts
        (Phase 08 spec section 41)."""
        self.client.force_authenticate(user=self.owner)
        list_response = self.client.get("/api/v1/inventory/", **self._headers())
        balance_id = list_response.data["results"][0]["id"]

        response = self.client.patch(
            f"/api/v1/inventory/{balance_id}/settings/",
            {"on_hand_quantity": "999999"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Silently ignored — never applied.
        get_response = self.client.get(f"/api/v1/inventory/{balance_id}/", **self._headers())
        self.assertEqual(get_response.data["data"]["on_hand_quantity"], "100.0000")

    def test_cross_tenant_balance_not_visible(self):
        other_tenant, other_owner, other_business, other_warehouse = make_tenant_with_warehouse()
        other_product = make_product(other_tenant, sku="BAL-FOREIGN")
        create_opening_stock(warehouse=other_warehouse, product=other_product, quantity=Decimal("10"))

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/inventory/", **self._headers())
        skus = {row["sku"] for row in response.data["results"]}
        self.assertNotIn("BAL-FOREIGN", skus)


def make_warehouse_for_business(business):
    from apps.warehouses.tests.factories import make_warehouse

    return make_warehouse(business, name="Second Warehouse", code="WH2")
