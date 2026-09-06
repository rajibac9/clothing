"""Phase 08 spec section 46 — Stock adjustments."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.models import StockMovementType
from apps.inventory.services import adjust_stock, create_opening_stock
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class AdjustStockServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="ADJ-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("20"))

    def test_adjustment_in_increases_stock(self):
        movement, balance = adjust_stock(
            warehouse=self.warehouse, product=self.product, direction="in", quantity=Decimal("5"), reason="Found stock"
        )
        self.assertEqual(movement.movement_type, StockMovementType.ADJUSTMENT_IN)
        self.assertEqual(balance.on_hand_quantity, Decimal("25"))

    def test_adjustment_out_decreases_stock(self):
        movement, balance = adjust_stock(
            warehouse=self.warehouse, product=self.product, direction="out", quantity=Decimal("3"), reason="Damaged"
        )
        self.assertEqual(movement.movement_type, StockMovementType.ADJUSTMENT_OUT)
        self.assertEqual(balance.on_hand_quantity, Decimal("17"))

    def test_adjustment_requires_reason(self):
        with self.assertRaises(ApplicationError):
            adjust_stock(warehouse=self.warehouse, product=self.product, direction="out", quantity=Decimal("1"), reason="")

    def test_adjustment_out_insufficient_stock_rejected_when_negative_disabled(self):
        with self.assertRaises(ApplicationError):
            adjust_stock(warehouse=self.warehouse, product=self.product, direction="out", quantity=Decimal("999"), reason="Damaged")

    def test_adjustment_out_allowed_when_negative_stock_enabled(self):
        balance = self.warehouse.inventory_balances.get(item__product=self.product)
        balance.allow_negative_stock = True
        balance.save(update_fields=["allow_negative_stock"])

        _, balance = adjust_stock(
            warehouse=self.warehouse, product=self.product, direction="out", quantity=Decimal("999"), reason="Damaged"
        )
        self.assertEqual(balance.on_hand_quantity, Decimal("20") - Decimal("999"))

    def test_adjustment_invalid_direction_rejected(self):
        with self.assertRaises(ApplicationError):
            adjust_stock(warehouse=self.warehouse, product=self.product, direction="sideways", quantity=Decimal("1"), reason="x")


class AdjustStockAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="ADJ-API-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_adjust_out_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/adjust/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "product_id": str(self.product.public_id),
                "direction": "out",
                "quantity": "2",
                "reason": "Damaged in transit",
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["balance"]["on_hand_quantity"], "8.0000")

    def test_adjust_without_reason_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/adjust/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "product_id": str(self.product.public_id),
                "direction": "out",
                "quantity": "1",
                "reason": "",
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
