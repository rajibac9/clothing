"""
Phase 13 spec sections 28-29, 39-40 — concurrency safety for session
opening and checkout. TransactionTestCase for the same reason as every
other concurrency suite in this project: a real race between threads
needs each to see actually-committed state through separate
connections.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.inventory.services import create_opening_stock
from apps.pos.services import add_cart_item, checkout_pos_cart, open_session
from apps.pos.models import POSSession

from .factories import make_cart, make_product, make_tenant_with_register


class SessionOpeningConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()

    def test_two_concurrent_opens_only_one_succeeds(self):
        results = []

        def _open():
            try:
                open_session(tenant=self.tenant, register=self.register, cashier=self.owner, opening_cash=Decimal("0"))
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_open)
        thread_b = threading.Thread(target=_open)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        self.assertEqual(POSSession.objects.filter(register=self.register, status="open").count(), 1)


class CheckoutConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = open_session(tenant=self.tenant, register=self.register, cashier=self.owner, opening_cash=Decimal("0"))
        self.product = make_product(self.tenant, sku="RACE-POS-1", selling_price=Decimal("1"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1"))

    def test_two_carts_checking_out_the_last_unit_only_one_succeeds(self):
        cart_a = make_cart(self.tenant, self.session, created_by=self.owner)
        add_cart_item(cart=cart_a, product=self.product, quantity=Decimal("1"))
        cart_b = make_cart(self.tenant, self.session, created_by=self.owner)
        add_cart_item(cart=cart_b, product=self.product, quantity=Decimal("1"))

        results = []

        def _checkout(cart):
            try:
                checkout_pos_cart(cart=cart, actor=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_checkout, args=(cart_a,))
        thread_b = threading.Thread(target=_checkout, args=(cart_b,))
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
