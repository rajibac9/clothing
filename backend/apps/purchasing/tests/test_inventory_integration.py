"""
Phase 10 spec sections 3, 27 — posting a receipt must produce exactly
the Phase 08 inventory effects (InventoryBalance + StockMovement), via
receive_stock(), never a duplicated/parallel implementation.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.models import InventoryBalance, StockMovement, StockMovementType
from apps.purchasing.services import add_purchase_order_line, approve_purchase_order, create_goods_receipt, post_goods_receipt, send_purchase_order, submit_purchase_order

from .factories import make_product, make_purchase_order, make_tenant_with_supplier_and_warehouse


class InventoryIntegrationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="INV-INT-1")
        self.po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        self.line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("50"), unit_cost=Decimal("3"))
        self.po = submit_purchase_order(purchase_order=self.po)
        self.po = approve_purchase_order(purchase_order=self.po)
        self.po = send_purchase_order(purchase_order=self.po)

    def test_posting_creates_inventory_balance_and_movement(self):
        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("30")}]
        )
        post_goods_receipt(receipt=receipt, posted_by=self.owner)

        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("30"))

        movement = StockMovement.objects.get(
            warehouse=self.warehouse, item__product=self.product, movement_type=StockMovementType.RECEIPT
        )
        self.assertEqual(movement.quantity, Decimal("30"))
        self.assertEqual(movement.reference_type, "goods_receipt")
        self.assertEqual(movement.reference_id, str(receipt.public_id))
        self.assertEqual(movement.performed_by_id, self.owner.id)

    def test_two_receipts_accumulate_on_hand(self):
        r1 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("20")}]
        )
        post_goods_receipt(receipt=r1, posted_by=self.owner)
        r2 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("30")}]
        )
        post_goods_receipt(receipt=r2, posted_by=self.owner)

        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("50"))
        self.assertEqual(
            StockMovement.objects.filter(warehouse=self.warehouse, item__product=self.product, movement_type=StockMovementType.RECEIPT).count(),
            2,
        )

    def test_repost_via_retried_post_call_does_not_double_inventory(self):
        """Idempotency (spec section 28) — retrying the SAME post call
        (same receipt, already POSTED) must be rejected, never re-apply
        the stock increase."""
        from common.exceptions.exceptions import ApplicationError

        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("15")}]
        )
        post_goods_receipt(receipt=receipt, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            post_goods_receipt(receipt=receipt, posted_by=self.owner)

        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("15"))
