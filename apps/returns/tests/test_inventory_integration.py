"""
Phase 15 — receiving a return must produce exactly the Phase 08
inventory effect (InventoryBalance increase + a RETURN_IN StockMovement,
distinct from RECEIPT), via return_stock(), never a duplicated/parallel
implementation.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.models import InventoryBalance, StockMovement, StockMovementType
from apps.returns.services import add_return_line, create_sales_return, receive_return, submit_return, approve_return

from .factories import make_fulfilled_sales_order, make_product, make_tenant_with_warehouse, system_damaged_reason


class ReturnInventoryIntegrationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="INV-INT-RET-1")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("10"), unit_price=Decimal("5"), opening_stock=Decimal("100"), actor=self.owner)
        self.so_line = self.sales_order.lines.first()

    def _balance(self):
        return InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)

    def test_receiving_a_restockable_return_creates_a_return_in_movement(self):
        balance_before = self._balance().on_hand_quantity  # 100 - 10 sold = 90

        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("4"), is_restockable=True)
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)
        sales_return = approve_return(sales_return=sales_return, approved_by=self.owner)
        receive_return(sales_return=sales_return, received_by=self.owner)

        balance_after = self._balance().on_hand_quantity
        self.assertEqual(balance_after - balance_before, Decimal("4"))

        movement = StockMovement.objects.get(
            warehouse=self.warehouse, item__product=self.product, movement_type=StockMovementType.RETURN_IN
        )
        self.assertEqual(movement.quantity, Decimal("4"))
        self.assertEqual(movement.reference_type, "sales_return")

    def test_return_in_is_never_a_plain_receipt(self):
        """Distinct movement type from RECEIPT — different business event
        even though both increase on_hand the same way (Development
        Rule 44/README's own explicit distinction)."""
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("2"), is_restockable=True)
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)
        sales_return = approve_return(sales_return=sales_return, approved_by=self.owner)
        receive_return(sales_return=sales_return, received_by=self.owner)

        self.assertFalse(
            StockMovement.objects.filter(warehouse=self.warehouse, item__product=self.product, movement_type=StockMovementType.RECEIPT).exists()
        )
