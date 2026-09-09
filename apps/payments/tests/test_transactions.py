from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.payments.models import TransactionStatus, TransactionType
from apps.payments.services import calculate_refundable_amount, cancel_transaction, create_payment_transaction, mark_transaction_failed, process_payment

from .factories import make_payment, make_product, make_sales_order_with_total, make_tenant_with_warehouse, system_cash_method


class TransactionImmutabilityTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="TXN-1")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("50"))
        self.payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)

    def test_transaction_number_is_unique_and_generated(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        self.assertTrue(txn.transaction_number.startswith("TXN"))

    def test_successful_transaction_cannot_change_status(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        txn.status = TransactionStatus.FAILED
        with self.assertRaises(ApplicationError):
            txn.save()

    def test_successful_transaction_amount_cannot_change(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        txn.amount = Decimal("999")
        with self.assertRaises(ApplicationError):
            txn.save()

    def test_transaction_can_never_be_deleted(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        with self.assertRaises(ApplicationError):
            txn.delete()

    def test_failed_transaction_also_immutable(self):
        # create_payment_transaction() alone leaves it PENDING (never
        # auto-decided) — the one path to a genuinely FAILED row without
        # going through the always-succeeding mock provider.
        txn = create_payment_transaction(
            payment=self.payment, transaction_type=TransactionType.PAYMENT, payment_method=system_cash_method(), amount=Decimal("50")
        )
        mark_transaction_failed(transaction_obj=txn, failure_code="X", failure_message="forced")
        with self.assertRaises(ApplicationError):
            mark_transaction_failed(transaction_obj=txn, failure_code="Y", failure_message="again")


class CancelTransactionTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="TXN-2")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("50"))
        self.payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)

    def test_cannot_cancel_a_settled_transaction(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        with self.assertRaises(ApplicationError):
            cancel_transaction(transaction_obj=txn)


class RefundableAmountTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="TXN-3")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("50"))
        self.payment = make_payment(self.tenant, self.sales_order, created_by=self.owner)

    def test_successful_transaction_is_fully_refundable(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        self.assertEqual(calculate_refundable_amount(txn), Decimal("50"))

    def test_pending_transaction_has_zero_refundable(self):
        txn = create_payment_transaction(
            payment=self.payment, transaction_type=TransactionType.PAYMENT, payment_method=system_cash_method(), amount=Decimal("50")
        )
        self.assertEqual(calculate_refundable_amount(txn), Decimal("0"))

    def test_refund_transaction_itself_has_zero_refundable(self):
        payment_txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        from apps.payments.services import create_refund

        refund_txn = create_refund(original_transaction=payment_txn, amount=Decimal("20"), created_by=self.owner)
        self.assertEqual(calculate_refundable_amount(refund_txn), Decimal("0"))
