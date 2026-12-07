"""
Phase 12 spec sections 39-40, 65-66 — concurrency safety for order
numbering, stock reservation, and fulfillment posting. TransactionTestCase
for the same reason as apps.purchasing.tests.test_concurrency: a real
race between threads needs each to see actually-committed state through
separate connections.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.inventory.services import create_opening_stock
from apps.sales.models import SalesOrder
from apps.sales.services import (
    add_sales_order_line,
    confirm_sales_order,
    create_sales_fulfillment,
    create_sales_order,
    post_sales_fulfillment,
)

from .factories import make_product, make_tenant_with_warehouse


class OrderNumberingConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()

    def test_concurrent_so_creation_never_collides_on_number(self):
        results = []

        def _create():
            try:
                so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", lines=[])
                results.append(so.order_number)
            finally:
                connection.close()

        threads = [threading.Thread(target=_create) for _ in range(5)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(len(results), 5)
        self.assertEqual(len(set(results)), 5, f"Duplicate order numbers generated: {results}")
        self.assertEqual(SalesOrder.objects.filter(tenant=self.tenant).count(), 5)


class ReservationConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RACE-SO-1", selling_price=Decimal("1"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1"))

    def test_two_orders_confirming_for_the_last_unit_only_one_succeeds(self):
        """Available stock = 1. Two confirmed orders each want 1 unit —
        at most one confirmation may succeed (spec section 40)."""
        so_a = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", lines=[])
        add_sales_order_line(sales_order=so_a, product=self.product, quantity=Decimal("1"))
        so_b = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", lines=[])
        add_sales_order_line(sales_order=so_b, product=self.product, quantity=Decimal("1"))

        results = []

        def _confirm(so):
            try:
                confirm_sales_order(sales_order=so, confirmed_by=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_confirm, args=(so_a,))
        thread_b = threading.Thread(target=_confirm, args=(so_b,))
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])


class FulfillmentPostingConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RACE-SO-2", selling_price=Decimal("1"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", lines=[])
        self.line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("100"))
        self.so = confirm_sales_order(sales_order=self.so, confirmed_by=self.owner)

    def test_two_fulfillments_racing_to_fulfill_remaining_stock_never_overshoot(self):
        f1 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("70")}]
        )
        f2 = create_sales_fulfillment(
            tenant=self.tenant, sales_order=self.so, lines=[{"sales_order_line": self.line, "quantity": Decimal("70")}]
        )
        results = []

        def _post(fulfillment):
            try:
                post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_post, args=(f1,))
        thread_b = threading.Thread(target=_post, args=(f2,))
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        self.line.refresh_from_db()
        self.assertEqual(self.line.fulfilled_quantity, Decimal("70"))
        self.assertLessEqual(self.line.fulfilled_quantity, self.line.quantity)
