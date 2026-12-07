from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.payments.models import PaymentStatus, TransactionStatus, TransactionType
from apps.payments.services import create_refund, process_payment, process_refund

from .factories import make_payment, make_product, make_sales_order_with_total, make_tenant_with_warehouse, system_cash_method


class RefundServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="REF-1")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("100"))
        self.payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)
        self.payment_txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner)

    def test_full_refund_settles_and_updates_payment_status(self):
        refund_txn = create_refund(original_transaction=self.payment_txn, amount=Decimal("100"), reason="customer return", created_by=self.owner)
        refund_txn = process_refund(refund_transaction=refund_txn)
        self.assertEqual(refund_txn.transaction_type, TransactionType.REFUND)
        self.assertEqual(refund_txn.status, TransactionStatus.SUCCESS)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, PaymentStatus.REFUNDED)
        self.assertEqual(self.payment.amount_refunded, Decimal("100"))

    def test_partial_refund_leaves_partially_refunded(self):
        refund_txn = create_refund(original_transaction=self.payment_txn, amount=Decimal("40"), created_by=self.owner)
        process_refund(refund_transaction=refund_txn)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, PaymentStatus.PARTIALLY_REFUNDED)
        self.assertEqual(self.payment.amount_refunded, Decimal("40"))

    def test_refund_exceeding_original_amount_rejected(self):
        with self.assertRaises(ApplicationError):
            create_refund(original_transaction=self.payment_txn, amount=Decimal("150"), created_by=self.owner)

    def test_double_refund_exceeding_remaining_refundable_rejected(self):
        first = create_refund(original_transaction=self.payment_txn, amount=Decimal("60"), created_by=self.owner)
        process_refund(refund_transaction=first)
        with self.assertRaises(ApplicationError):
            create_refund(original_transaction=self.payment_txn, amount=Decimal("60"), created_by=self.owner)

    def test_refund_of_a_refund_rejected(self):
        refund_txn = create_refund(original_transaction=self.payment_txn, amount=Decimal("50"), created_by=self.owner)
        process_refund(refund_transaction=refund_txn)
        with self.assertRaises(ApplicationError):
            create_refund(original_transaction=refund_txn, amount=Decimal("10"), created_by=self.owner)

    def test_refund_of_unsuccessful_transaction_rejected(self):
        from apps.payments.services import create_payment_transaction

        other_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("20"))
        other_payment = make_payment(self.tenant, other_order, created_by=self.owner)
        pending_txn = create_payment_transaction(
            payment=other_payment, transaction_type=TransactionType.PAYMENT, payment_method=system_cash_method(), amount=Decimal("20")
        )
        with self.assertRaises(ApplicationError):
            create_refund(original_transaction=pending_txn, amount=Decimal("10"), created_by=self.owner)

    def test_refund_reason_and_reference_recorded(self):
        refund_txn = create_refund(original_transaction=self.payment_txn, amount=Decimal("100"), reason="damaged goods", created_by=self.owner)
        self.assertEqual(refund_txn.refund_reason, "damaged goods")
        self.assertEqual(refund_txn.refund_of_id, self.payment_txn.pk)

    def test_refund_idempotency_key_returns_same_transaction(self):
        r1 = create_refund(original_transaction=self.payment_txn, amount=Decimal("30"), created_by=self.owner, idempotency_key="refund-retry")
        r2 = create_refund(original_transaction=self.payment_txn, amount=Decimal("30"), created_by=self.owner, idempotency_key="refund-retry")
        self.assertEqual(r1.pk, r2.pk)
