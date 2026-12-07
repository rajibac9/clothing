"""
Concurrent redemption (Phase 20 spec section 32) — a TransactionTestCase
so real, separate DB transactions actually run concurrently, mirroring
every other concurrency suite in this project.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.loyalty.models import LoyaltyAccount
from apps.loyalty.services import adjust_points, redeem_points

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class RedemptionConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business)
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        adjust_points(account=self.account, points=500, reason="seed", actor=self.owner)

    def test_two_concurrent_redemptions_never_both_succeed_when_only_one_can(self):
        results = []

        def _redeem():
            try:
                account = LoyaltyAccount.objects.get(pk=self.account.pk)
                redeem_points(account=account, program=self.program, points=400, actor=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_redeem)
        thread_b = threading.Thread(target=_redeem)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        account = LoyaltyAccount.objects.get(pk=self.account.pk)
        self.assertEqual(account.points_balance, 100)  # 500 - 400, never -300
        self.assertGreaterEqual(account.points_balance, 0)


class EarningConcurrencyTests(TransactionTestCase):
    def setUp(self):
        from apps.inventory.services import create_opening_stock
        from apps.warehouses.tests.factories import make_warehouse

        from .factories import make_product

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.warehouse = make_warehouse(self.business)
        self.program = make_loyalty_program(self.tenant, self.business, points_per_currency_unit=Decimal("1"))
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        self.product = make_product(self.tenant, selling_price=Decimal("100"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))

    def test_two_concurrent_sales_both_earn_correctly_no_lost_update(self):
        from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_order

        results = []

        def _sell():
            try:
                so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", customer=self.customer)
                add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"))
                confirm_sales_order(sales_order=so, confirmed_by=self.owner)
                results.append("ok")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_sell)
        thread_b = threading.Thread(target=_sell)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(results, ["ok", "ok"])
        account = LoyaltyAccount.objects.get(pk=self.account.pk)
        self.assertEqual(account.points_balance, 200)  # both $100 sales counted, no lost update
