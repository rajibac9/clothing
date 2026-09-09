"""
Phase 12 spec sections 3, 27-30 — posting a fulfillment must produce
exactly the Phase 08 inventory effects (InventoryBalance decrease +
StockMovement SALE + reservation release), via sell_stock()/
release_reservation(), never a duplicated/parallel implementation.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.models import InventoryBalance, ReservationStatus, StockMovement, StockMovementType, StockReservation
from apps.inventory.services import create_opening_stock
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_fulfillment, post_sales_fulfillment

from .factories import make_product, make_sales_order, make_tenant_with_warehouse


class InventoryIntegrationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="INV-INT-SO-1", selling_price=Decimal("5"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.so = make_sales_order(self.tenant, self.warehouse)
        self.line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("50"))
        self.so = confirm_sales_order(sales_order=self.so, confirmed_by=self.owner)

    def test_confirm_reserves_without_touching_on_hand(self):
        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("100"))
        self.assertEqual(balance.reserved_quantity, Decimal("50"))
        self.assertEqual(balance.available_quantity, Decimal("50"))

    def test_posting_decreases_on_hand_and_releases_reservation(self):
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("30")}]
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)

        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("70"))
        self.assertEqual(balance.reserved_quantity, Decimal("20"))  # 50 reserved - 30 released

        movement = StockMovement.objects.get(
            warehouse=self.warehouse, item__product=self.product, movement_type=StockMovementType.SALE
        )
        self.assertEqual(movement.quantity, Decimal("-30"))
        self.assertEqual(movement.reference_type, "sales_fulfillment")
        self.assertEqual(movement.reference_id, str(fulfillment.public_id))

        reservation = StockReservation.objects.get(reference_type="sales_order_line", reference_id=str(self.line.pk))
        self.assertEqual(reservation.status, ReservationStatus.ACTIVE)
        self.assertEqual(reservation.remaining_quantity, Decimal("20"))

    def test_full_fulfillment_fully_releases_reservation(self):
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("50")}]
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)

        reservation = StockReservation.objects.get(reference_type="sales_order_line", reference_id=str(self.line.pk))
        self.assertEqual(reservation.status, ReservationStatus.RELEASED)
        self.assertEqual(reservation.remaining_quantity, Decimal("0"))

        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("50"))
        self.assertEqual(balance.reserved_quantity, Decimal("0"))

    def test_repost_via_retried_post_call_does_not_double_deduct(self):
        from common.exceptions.exceptions import ApplicationError

        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("15")}]
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)

        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("85"))
