"""
Phase 15 — two concurrent returns claiming the same SalesOrderLine's
last returnable unit must serialize, never both succeed and overclaim.
TransactionTestCase for the same reason as every other concurrency
suite in this project.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.returns.services import add_return_line, create_sales_return
from apps.sales.models import SalesOrderLine

from .factories import make_fulfilled_sales_order, make_product, make_tenant_with_warehouse, system_damaged_reason


class ReturnClaimConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RACE-RET-1")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("10"), actor=self.owner)
        self.so_line = self.sales_order.lines.first()

    def test_two_concurrent_returns_for_the_last_unit_only_one_succeeds(self):
        return_a = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        return_b = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)

        results = []

        def _add(sales_return):
            try:
                add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("1"))
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_add, args=(return_a,))
        thread_b = threading.Thread(target=_add, args=(return_b,))
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        line = SalesOrderLine.objects.get(pk=self.so_line.pk)
        self.assertEqual(line.returned_quantity, Decimal("1"))
