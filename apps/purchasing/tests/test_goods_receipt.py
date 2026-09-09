"""Phase 10 spec sections 20-31 — Goods Receipt creation, receiving, posting, over-receiving, idempotency."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.purchasing.services import (
    add_purchase_order_line,
    approve_purchase_order,
    cancel_goods_receipt,
    create_goods_receipt,
    post_goods_receipt,
    send_purchase_order,
    submit_purchase_order,
)

from .factories import make_product, make_purchase_order, make_tenant_with_supplier_and_warehouse, make_warehouse


class GoodsReceiptTestBase(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="GR-1")
        self.po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        self.line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("100"), unit_cost=Decimal("5"))

    def _send(self):
        submit_purchase_order(purchase_order=self.po)
        approve_purchase_order(purchase_order=self.po)
        send_purchase_order(purchase_order=self.po)
        self.po.refresh_from_db()


class GoodsReceiptCreationTests(GoodsReceiptTestBase):
    def test_cannot_receive_against_draft_po(self):
        with self.assertRaises(ApplicationError):
            create_goods_receipt(
                tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}]
            )

    def test_receipt_number_generated(self):
        self._send()
        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("40")}]
        )
        self.assertTrue(receipt.receipt_number.startswith("GR-"))
        self.assertEqual(receipt.status, "draft")

    def test_over_receiving_rejected_at_create(self):
        self._send()
        with self.assertRaises(ApplicationError):
            create_goods_receipt(
                tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("101")}]
            )

    def test_cross_tenant_po_rejected(self):
        other_tenant, _, _, _, _ = make_tenant_with_supplier_and_warehouse()
        with self.assertRaises(ApplicationError):
            create_goods_receipt(
                tenant=other_tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("1")}]
            )

    def test_receipt_defaults_to_po_warehouse(self):
        self._send()
        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}]
        )
        self.assertEqual(receipt.warehouse_id, self.warehouse.id)

    def test_receipt_can_target_different_tenant_warehouse(self):
        self._send()
        other_warehouse = make_warehouse(self.business, name="Second WH", code="WH2")
        receipt = create_goods_receipt(
            tenant=self.tenant,
            purchase_order=self.po,
            warehouse=other_warehouse,
            lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}],
        )
        self.assertEqual(receipt.warehouse_id, other_warehouse.id)

    def test_idempotency_key_returns_same_receipt(self):
        self._send()
        r1 = create_goods_receipt(
            tenant=self.tenant,
            purchase_order=self.po,
            lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}],
            idempotency_key="create-key-1",
        )
        r2 = create_goods_receipt(
            tenant=self.tenant,
            purchase_order=self.po,
            lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}],
            idempotency_key="create-key-1",
        )
        self.assertEqual(r1.pk, r2.pk)


class GoodsReceiptPostingTests(GoodsReceiptTestBase):
    def setUp(self):
        super().setUp()
        self._send()

    def test_partial_then_full_receiving(self):
        r1 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("40")}]
        )
        post_goods_receipt(receipt=r1, posted_by=self.owner)
        self.po.refresh_from_db()
        self.line.refresh_from_db()
        self.assertEqual(self.po.status, "partially_received")
        self.assertEqual(self.line.received_quantity, Decimal("40"))
        self.assertEqual(self.line.remaining_quantity, Decimal("60"))

        r2 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("60")}]
        )
        post_goods_receipt(receipt=r2, posted_by=self.owner)
        self.po.refresh_from_db()
        self.line.refresh_from_db()
        self.assertEqual(self.po.status, "received")
        self.assertEqual(self.line.received_quantity, Decimal("100"))
        self.assertTrue(self.line.is_fully_received)

    def test_over_receiving_rejected_at_post_time(self):
        """A second receipt created concurrently before the first posts
        can still individually pass the create-time check but must be
        rejected at POST time once the real remaining quantity is known."""
        r1 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("70")}]
        )
        r2 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("70")}]
        )
        post_goods_receipt(receipt=r1, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            post_goods_receipt(receipt=r2, posted_by=self.owner)

    def test_posting_twice_rejected(self):
        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}]
        )
        post_goods_receipt(receipt=receipt, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            post_goods_receipt(receipt=receipt, posted_by=self.owner)

    def test_posted_receipt_cannot_be_cancelled(self):
        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}]
        )
        post_goods_receipt(receipt=receipt, posted_by=self.owner)
        with self.assertRaises(ApplicationError):
            cancel_goods_receipt(receipt=receipt)

    def test_draft_receipt_can_be_cancelled(self):
        receipt = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("10")}]
        )
        cancelled = cancel_goods_receipt(receipt=receipt)
        self.assertEqual(cancelled.status, "cancelled")

    def test_cannot_post_receipt_with_wrong_po_line(self):
        other_product = make_product(self.tenant, sku="GR-OTHER")
        other_po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        other_line = add_purchase_order_line(purchase_order=other_po, product=other_product, quantity=Decimal("5"), unit_cost=Decimal("1"))
        with self.assertRaises(ApplicationError):
            create_goods_receipt(
                tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": other_line, "quantity": Decimal("1")}]
            )
