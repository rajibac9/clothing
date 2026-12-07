"""Phase 08 spec section 46 — Opening stock."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.models import StockMovement, StockMovementType
from apps.inventory.services import create_opening_stock, get_or_create_item
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse, make_variant, make_variant_attribute


class OpeningStockServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="OPEN-1")

    def test_opening_stock_creates_movement_and_balance(self):
        movement, balance = create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.assertEqual(movement.movement_type, StockMovementType.OPENING)
        self.assertEqual(movement.quantity, Decimal("100"))
        self.assertEqual(balance.on_hand_quantity, Decimal("100"))
        self.assertEqual(balance.reserved_quantity, Decimal("0"))
        self.assertEqual(balance.available_quantity, Decimal("100"))

    def test_opening_stock_records_audit_info(self):
        movement, _ = create_opening_stock(
            warehouse=self.warehouse, product=self.product, quantity=Decimal("10"), performed_by=self.owner, reason="Initial stock"
        )
        self.assertEqual(movement.performed_by, self.owner)
        self.assertEqual(movement.reason, "Initial stock")
        self.assertIsNotNone(movement.occurred_at)
        self.assertEqual(movement.reference_type, "opening_stock")

    def test_opening_stock_cannot_be_recorded_twice(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))
        with self.assertRaises(ApplicationError):
            create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("5"))

    def test_opening_stock_quantity_must_be_positive(self):
        with self.assertRaises(ApplicationError):
            create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("0"))
        with self.assertRaises(ApplicationError):
            create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("-5"))

    def test_opening_stock_for_variant_tracked_independently(self):
        color, options = make_variant_attribute(self.tenant, "OpenColor", ["Black", "White"])
        variant_a = make_variant(self.product, sku="OPEN-1-A", attribute_pairs=[(color, options["Black"])])
        variant_b = make_variant(self.product, sku="OPEN-1-B", attribute_pairs=[(color, options["White"])])

        _, balance_a = create_opening_stock(warehouse=self.warehouse, variant=variant_a, quantity=Decimal("30"))
        _, balance_b = create_opening_stock(warehouse=self.warehouse, variant=variant_b, quantity=Decimal("20"))

        self.assertEqual(balance_a.on_hand_quantity, Decimal("30"))
        self.assertEqual(balance_b.on_hand_quantity, Decimal("20"))
        self.assertNotEqual(balance_a.item_id, balance_b.item_id)

    def test_opening_stock_idempotency_key_prevents_duplicate(self):
        movement_1, balance_1 = create_opening_stock(
            warehouse=self.warehouse, product=self.product, quantity=Decimal("50"), idempotency_key="open-req-1"
        )
        movement_2, balance_2 = create_opening_stock(
            warehouse=self.warehouse, product=self.product, quantity=Decimal("50"), idempotency_key="open-req-1"
        )
        self.assertEqual(movement_1.pk, movement_2.pk)
        self.assertEqual(balance_1.on_hand_quantity, Decimal("50"))  # not applied twice
        self.assertEqual(StockMovement.objects.filter(item=get_or_create_item(product=self.product)).count(), 1)

    def test_opening_stock_cross_tenant_warehouse_rejected(self):
        other_tenant, _owner, _business, other_warehouse = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            create_opening_stock(warehouse=other_warehouse, product=self.product, quantity=Decimal("10"))


class OpeningStockAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="OPEN-API-1")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_opening_stock_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/opening-stock/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "75"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["balance"]["on_hand_quantity"], "75.0000")
        self.assertEqual(response.data["data"]["movement"]["movement_type"], "opening")

    def test_opening_stock_requires_product_or_variant(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/opening-stock/",
            {"warehouse_id": str(self.warehouse.public_id), "quantity": "10"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
