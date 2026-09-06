"""
Phase 08 spec sections 11-12 — concurrency safety.

Uses TransactionTestCase (not the default TestCase) because a real race
between two threads requires each to see its own actually-committed
database state through separate connections — TestCase wraps every test
in one outer transaction, which would make a second thread block
indefinitely waiting for a lock the first thread never releases until
the whole test ends.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from apps.inventory.services import adjust_stock, create_opening_stock
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class ConcurrentStockAdjustmentTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RACE-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))

    def test_concurrent_adjustments_never_overshoot_available_stock(self):
        """Stock = 10. Two threads each try to remove 7 concurrently with
        negative stock disabled — at most one may succeed; the balance
        must never go negative and must reflect exactly one deduction."""
        results = []

        def _attempt():
            try:
                adjust_stock(
                    warehouse=self.warehouse, product=self.product, direction="out", quantity=Decimal("7"), reason="race test"
                )
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_attempt)
        thread_b = threading.Thread(target=_attempt)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])

        balance = self.warehouse.inventory_balances.get(item__product=self.product)
        self.assertEqual(balance.on_hand_quantity, Decimal("3"))
        self.assertGreaterEqual(balance.on_hand_quantity, Decimal("0"))
