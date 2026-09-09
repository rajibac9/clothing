"""
Phase 10 spec sections 29, 55 — concurrency safety for document
numbering and receipt posting. TransactionTestCase (not TestCase) for
the same reason as apps.inventory.tests.test_concurrency: a real race
between threads needs each to see actually-committed state through
separate connections.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.purchasing.models import PurchaseOrder
from apps.purchasing.services import add_purchase_order_line, approve_purchase_order, create_goods_receipt, create_purchase_order, post_goods_receipt, send_purchase_order, submit_purchase_order

from .factories import make_product, make_tenant_with_supplier_and_warehouse


class DocumentNumberingConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()

    def test_concurrent_po_creation_never_collides_on_number(self):
        results = []

        def _create():
            try:
                po = create_purchase_order(tenant=self.tenant, supplier=self.supplier, warehouse=self.warehouse, lines=[])
                results.append(po.po_number)
            finally:
                connection.close()

        threads = [threading.Thread(target=_create) for _ in range(5)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(len(results), 5)
        self.assertEqual(len(set(results)), 5, f"Duplicate PO numbers generated: {results}")
        self.assertEqual(PurchaseOrder.objects.filter(tenant=self.tenant).count(), 5)


class ReceiptPostingConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="RACE-PO-1")
        self.po = create_purchase_order(tenant=self.tenant, supplier=self.supplier, warehouse=self.warehouse, lines=[])
        self.line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("100"), unit_cost=Decimal("1"))
        self.po = submit_purchase_order(purchase_order=self.po)
        self.po = approve_purchase_order(purchase_order=self.po)
        self.po = send_purchase_order(purchase_order=self.po)

    def test_two_receipts_racing_to_receive_remaining_stock_never_overshoot(self):
        """Ordered = 100. Two receipts each try to receive 70
        concurrently — at most one may succeed; the PO line's
        received_quantity must never exceed 100."""
        r1 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("70")}]
        )
        r2 = create_goods_receipt(
            tenant=self.tenant, purchase_order=self.po, lines=[{"purchase_order_line": self.line, "quantity": Decimal("70")}]
        )
        results = []

        def _post(receipt):
            try:
                post_goods_receipt(receipt=receipt, posted_by=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_post, args=(r1,))
        thread_b = threading.Thread(target=_post, args=(r2,))
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        self.line.refresh_from_db()
        self.assertEqual(self.line.received_quantity, Decimal("70"))
        self.assertLessEqual(self.line.received_quantity, self.line.quantity)
