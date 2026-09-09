"""
Phase 14 spec section 52 — two concurrent payment attempts against the
same remaining balance must serialize, never both succeed and overpay.
TransactionTestCase for the same reason as every other concurrency
suite in this project: a real race between threads needs each to see
actually-committed state through separate connections.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.payments.models import Payment, PaymentStatus
from apps.payments.services import get_or_create_payment, process_payment

from .factories import make_product, make_sales_order_with_total, make_tenant_with_warehouse, system_cash_method


class ProcessPaymentConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RACE-PAY-1")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("100"))
        self.payment = get_or_create_payment(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)

    def test_two_concurrent_full_payments_only_one_succeeds(self):
        results = []

        def _pay():
            try:
                process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_pay)
        thread_b = threading.Thread(target=_pay)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        payment = Payment.objects.get(pk=self.payment.pk)
        self.assertEqual(payment.status, PaymentStatus.PAID)
        self.assertEqual(payment.amount_paid, Decimal("100"))
