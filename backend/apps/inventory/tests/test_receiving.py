"""Phase 08 spec section 46 — Stock receiving (generic; NOT purchasing)."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.models import StockMovementType
from apps.inventory.services import create_opening_stock, receive_stock
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class ReceiveStockServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RECV-1")

    def test_receive_increases_on_hand(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))
        movement, balance = receive_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("50"))
        self.assertEqual(movement.movement_type, StockMovementType.RECEIPT)
        self.assertEqual(balance.on_hand_quantity, Decimal("60"))

    def test_receive_without_prior_opening_stock_creates_balance(self):
        _, balance = receive_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("25"))
        self.assertEqual(balance.on_hand_quantity, Decimal("25"))

    def test_receive_invalid_quantity_rejected(self):
        with self.assertRaises(ApplicationError):
            receive_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("0"))
        with self.assertRaises(ApplicationError):
            receive_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("-1"))

    def test_receive_cross_tenant_rejected(self):
        other_tenant, _owner, _business, other_warehouse = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            receive_stock(warehouse=other_warehouse, product=self.product, quantity=Decimal("5"))

    def test_receive_creates_traceable_movement(self):
        movement, _ = receive_stock(
            warehouse=self.warehouse, product=self.product, quantity=Decimal("5"), reference_type="manual", reference_id="RCV-001"
        )
        self.assertEqual(movement.reference_type, "manual")
        self.assertEqual(movement.reference_id, "RCV-001")


class ReceiveStockAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RECV-API-1")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_receive_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/receive/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "40"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["balance"]["on_hand_quantity"], "40.0000")

    def test_receive_cross_tenant_warehouse_id_rejected(self):
        other_tenant, _owner, _business, other_warehouse = make_tenant_with_warehouse()
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/receive/",
            {"warehouse_id": str(other_warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "10"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
