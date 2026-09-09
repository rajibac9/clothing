from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.payments.models import PaymentStatus, TransactionStatus
from apps.payments.services import cancel_payment, process_payment

from .factories import make_payment, make_product, make_sales_order_with_total, make_tenant_with_warehouse, system_card_method, system_cash_method


class GetOrCreatePaymentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="PAY-1")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("2"), unit_price=Decimal("25"))

    def test_payment_snapshots_amount_due_from_sales_order(self):
        payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)
        self.assertEqual(payment.amount_due, Decimal("50.0000"))
        self.assertEqual(payment.status, PaymentStatus.UNPAID)

    def test_get_or_create_is_idempotent(self):
        first = make_payment(self.tenant, self.sales_order, created_by=self.owner)
        second = make_payment(self.tenant, self.sales_order, created_by=self.owner)
        self.assertEqual(first.pk, second.pk)

    def test_cross_tenant_sales_order_rejected(self):
        other_tenant, _, _, _ = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            make_payment(other_tenant, self.sales_order)

    def test_one_to_one_with_sales_order(self):
        payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)
        self.sales_order.refresh_from_db()
        self.assertEqual(self.sales_order.payment.pk, payment.pk)


class ProcessPaymentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="PAY-2")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("100"))
        self.payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)

    def test_full_cash_payment_settles_immediately(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner)
        self.assertEqual(txn.status, TransactionStatus.SUCCESS)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, PaymentStatus.PAID)
        self.assertEqual(self.payment.amount_paid, Decimal("100"))

    def test_cash_tendered_computes_change(self):
        txn = process_payment(
            payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), amount_tendered=Decimal("120"), created_by=self.owner
        )
        self.assertEqual(txn.amount_tendered, Decimal("120"))
        self.assertEqual(txn.change_amount, Decimal("20"))

    def test_cash_tendered_below_amount_rejected(self):
        with self.assertRaises(ApplicationError):
            process_payment(
                payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), amount_tendered=Decimal("50"), created_by=self.owner
            )

    def test_partial_payment_leaves_partially_paid(self):
        process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("40"), created_by=self.owner)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, PaymentStatus.PARTIALLY_PAID)
        self.assertEqual(self.payment.remaining_amount, Decimal("60"))

    def test_split_tender_completes_payment(self):
        # Split across two separate cash transactions (CARD would need a
        # provider — exercised separately in test_card_without_provider_rejected).
        process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("40"), created_by=self.owner)
        self.payment.refresh_from_db()
        process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("60"), created_by=self.owner)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, PaymentStatus.PAID)
        self.assertEqual(self.payment.amount_paid, Decimal("100"))
        self.assertEqual(self.payment.transactions.count(), 2)

    def test_overpayment_rejected(self):
        with self.assertRaises(ApplicationError):
            process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("150"), created_by=self.owner)

    def test_payment_exceeding_remaining_balance_rejected(self):
        process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("60"), created_by=self.owner)
        self.payment.refresh_from_db()
        with self.assertRaises(ApplicationError):
            process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("60"), created_by=self.owner)

    def test_card_without_provider_rejected(self):
        with self.assertRaises(ApplicationError):
            process_payment(payment=self.payment, payment_method=system_card_method(), amount=Decimal("100"), created_by=self.owner)

    def test_inactive_payment_method_rejected(self):
        from apps.payments.services import deactivate_payment_method

        from .factories import make_custom_method

        method = deactivate_payment_method(method=make_custom_method(self.tenant))
        with self.assertRaises(ApplicationError):
            process_payment(payment=self.payment, payment_method=method, amount=Decimal("10"), created_by=self.owner)

    def test_idempotency_key_returns_same_transaction(self):
        txn1 = process_payment(
            payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner, idempotency_key="retry-1"
        )
        txn2 = process_payment(
            payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner, idempotency_key="retry-1"
        )
        self.assertEqual(txn1.pk, txn2.pk)


class CancelPaymentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="PAY-3")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("30"))
        self.payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)

    def test_cancel_unpaid_payment(self):
        payment = cancel_payment(payment=self.payment)
        self.assertEqual(payment.status, PaymentStatus.CANCELLED)

    def test_cannot_cancel_already_cancelled(self):
        cancel_payment(payment=self.payment)
        self.payment.refresh_from_db()
        with self.assertRaises(ApplicationError):
            cancel_payment(payment=self.payment)

    def test_cannot_cancel_a_paid_payment(self):
        process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("30"), created_by=self.owner)
        self.payment.refresh_from_db()
        with self.assertRaises(ApplicationError):
            cancel_payment(payment=self.payment)
