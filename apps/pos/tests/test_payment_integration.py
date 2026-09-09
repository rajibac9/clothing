"""
Phase 14 spec section 27 — POS checkout now creates and settles a real
`Payment`/`PaymentTransaction` instead of Phase 13's own label-only
`tender_type`, and the session's own cash accounting
(`calculate_expected_cash`/`calculate_session_summary`) reflects real
transaction amounts, including a genuine split-tender sale.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.payments.models import PaymentStatus, TransactionStatus
from apps.pos.services import calculate_expected_cash, calculate_session_summary, checkout_pos_cart

from .factories import make_cart, make_product, make_session, make_tenant_with_register


def _add_item(cart, product, quantity):
    from apps.pos.services import add_cart_item

    return add_cart_item(cart=cart, product=product, quantity=quantity)


class CheckoutCreatesRealPaymentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner)
        self.product = make_product(self.tenant, sku="POSPAY-1", selling_price=Decimal("25"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))

    def test_default_checkout_settles_full_cash_payment(self):
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        _add_item(cart, self.product, Decimal("2"))
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner)

        payment = sales_order.payment
        self.assertEqual(payment.status, PaymentStatus.PAID)
        self.assertEqual(payment.amount_paid, Decimal("50"))
        txn = payment.transactions.get()
        self.assertEqual(txn.status, TransactionStatus.SUCCESS)
        self.assertEqual(txn.payment_method.code, "CASH")

    def test_checkout_with_explicit_split_tender(self):
        from apps.payments.tests.factories import system_cash_method

        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        _add_item(cart, self.product, Decimal("2"))
        tenders = [
            {"payment_method": system_cash_method(), "amount": Decimal("30")},
            {"payment_method": system_cash_method(), "amount": Decimal("20")},
        ]
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner, tenders=tenders)

        payment = sales_order.payment
        self.assertEqual(payment.status, PaymentStatus.PAID)
        self.assertEqual(payment.transactions.count(), 2)


class SessionCashAccountingUsesRealPaymentsTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner, opening_cash=Decimal("100"))
        self.product = make_product(self.tenant, sku="POSPAY-2", selling_price=Decimal("40"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))

    def test_expected_cash_reflects_real_cash_transaction_amount(self):
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        _add_item(cart, self.product, Decimal("1"))
        checkout_pos_cart(cart=cart, actor=self.owner)

        self.session.refresh_from_db()
        expected = calculate_expected_cash(session=self.session)
        self.assertEqual(expected, Decimal("140"))

    def test_split_tender_only_cash_portion_counts_toward_expected_cash(self):
        from apps.payments.tests.factories import system_cash_method

        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        _add_item(cart, self.product, Decimal("1"))
        tenders = [{"payment_method": system_cash_method(), "amount": Decimal("40")}]
        checkout_pos_cart(cart=cart, actor=self.owner, tenders=tenders)

        self.session.refresh_from_db()
        expected = calculate_expected_cash(session=self.session)
        self.assertEqual(expected, Decimal("140"))

    def test_session_summary_reports_cash_sales(self):
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        _add_item(cart, self.product, Decimal("1"))
        checkout_pos_cart(cart=cart, actor=self.owner)

        self.session.refresh_from_db()
        summary = calculate_session_summary(session=self.session)
        self.assertEqual(summary["cash_sales"], Decimal("40"))

    def test_refund_reduces_expected_cash(self):
        from apps.payments.services import create_refund, process_refund

        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        _add_item(cart, self.product, Decimal("1"))
        _, sales_order, _ = checkout_pos_cart(cart=cart, actor=self.owner)
        payment = sales_order.payment
        payment_txn = payment.transactions.get()

        refund_txn = create_refund(original_transaction=payment_txn, amount=Decimal("40"), created_by=self.owner)
        process_refund(refund_transaction=refund_txn)

        self.session.refresh_from_db()
        expected = calculate_expected_cash(session=self.session)
        self.assertEqual(expected, Decimal("100"))
