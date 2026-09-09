"""Phase 12 spec sections 30-38 — Sales Fulfillment creation, posting, partial/full, over-fulfillment, idempotency."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.inventory.services import create_opening_stock
from apps.sales.services import (
    add_sales_order_line,
    cancel_sales_fulfillment,
    confirm_sales_order,
    create_sales_fulfillment,
    post_sales_fulfillment,
)

from .factories import make_product, make_sales_order, make_tenant_with_warehouse


class SalesFulfillmentTestBase(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SF-1", selling_price=Decimal("10"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.so = make_sales_order(self.tenant, self.warehouse)
        self.line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("100"))
        self.so = confirm_sales_order(sales_order=self.so, confirmed_by=self.owner)


class SalesFulfillmentCreationTests(SalesFulfillmentTestBase):
    def test_cannot_fulfill_draft_order(self):
        other_so = make_sales_order(self.tenant, self.warehouse)
        other_line = add_sales_order_line(sales_order=other_so, product=self.product, quantity=Decimal("1"))
        with self.assertRaises(ApplicationError):
            create_sales_fulfillment(
                tenant=self.tenant, sales_order=other_so, lines=[{"sales_order_line": other_line, "quantity": Decimal("1")}]
            )

    def test_fulfillment_number_generated(self):
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("40")}]
        )
        self.assertTrue(fulfillment.fulfillment_number.startswith("FUL-"))
        self.assertEqual(fulfillment.status, "draft")

    def test_over_fulfillment_rejected_at_create(self):
        with self.assertRaises(ApplicationError):
            create_sales_fulfillment(
                tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("101")}]
            )

    def test_cross_tenant_so_rejected(self):
        other_tenant, _, _, _ = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            create_sales_fulfillment(
                tenant=other_tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("1")}]
            )

    def test_idempotency_key_returns_same_fulfillment(self):
        f1 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("10")}],
            idempotency_key="create-key-1",
        )
        f2 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("10")}],
            idempotency_key="create-key-1",
        )
        self.assertEqual(f1.pk, f2.pk)


class SalesFulfillmentPostingTests(SalesFulfillmentTestBase):
    def test_partial_then_full_fulfillment(self):
        f1 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("40")}]
        )
        post_sales_fulfillment(fulfillment=f1, posted_by=self.owner)
        self.so.refresh_from_db()
        self.line.refresh_from_db()
        self.assertEqual(self.so.status, "partially_fulfilled")
        self.assertEqual(self.line.fulfilled_quantity, Decimal("40"))
        self.assertEqual(self.line.remaining_quantity, Decimal("60"))

        f2 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("60")}]
        )
        post_sales_fulfillment(fulfillment=f2, posted_by=self.owner)
        self.so.refresh_from_db()
        self.line.refresh_from_db()
        self.assertEqual(self.so.status, "fulfilled")
        self.assertEqual(self.line.fulfilled_quantity, Decimal("100"))
        self.assertTrue(self.line.is_fully_fulfilled)

    def test_over_fulfillment_rejected_at_post_time(self):
        f1 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("70")}]
        )
        f2 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("70")}]
        )
        post_sales_fulfillment(fulfillment=f1, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            post_sales_fulfillment(fulfillment=f2, posted_by=self.owner)

    def test_posting_twice_rejected(self):
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("10")}]
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)

    def test_posted_fulfillment_cannot_be_cancelled(self):
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("10")}]
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            cancel_sales_fulfillment(fulfillment=fulfillment)

    def test_draft_fulfillment_can_be_cancelled(self):
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("10")}]
        )
        cancelled = cancel_sales_fulfillment(fulfillment=fulfillment)
        self.assertEqual(cancelled.status, "cancelled")

    def test_cannot_fulfill_after_order_cancelled(self):
        from apps.sales.services import cancel_sales_order

        self.so = cancel_sales_order(sales_order=self.so)
        with self.assertRaises(ApplicationError):
            create_sales_fulfillment(
                tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("1")}]
            )

    def test_cannot_cancel_order_after_partial_fulfillment(self):
        from apps.sales.services import cancel_sales_order

        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("10")}]
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        self.so.refresh_from_db()
        with self.assertRaises(ApplicationError):
            cancel_sales_order(sales_order=self.so)
