"""Sales/payment alert wiring — spec sections 17-18, 20, 85."""

from decimal import Decimal

from django.test import TestCase

from apps.notifications.choices import NotificationType
from apps.notifications.models import Notification
from apps.payments.models import TransactionStatus, TransactionType
from apps.payments.services.transactions import create_payment_transaction, mark_transaction_failed, mark_transaction_success
from apps.inventory.services import create_opening_stock
from apps.payments.tests.factories import make_payment, make_sales_order_with_total, make_tenant_with_warehouse, system_cash_method
from apps.products.tests.factories import make_product
from apps.roles.tests.factories import add_member, make_user
from apps.sales.services import cancel_sales_order, confirm_sales_order, create_sales_order


class SalesAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.manager = make_user("sales_alert_mgr")
        add_member(self.tenant, self.manager, role_codes=["SALES_MANAGER"])

    def test_large_sale_notifies(self):
        product = make_product(self.tenant, selling_price=Decimal("1500"))
        create_opening_stock(warehouse=self.warehouse, product=product, quantity=Decimal("200"))
        order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": product, "quantity": Decimal("100"), "unit_price": Decimal("1500")}],
        )
        confirm_sales_order(sales_order=order, confirmed_by=self.owner)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LARGE_SALE).exists())
        self.assertFalse(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LARGE_DISCOUNT).exists())

    def test_large_discount_notifies(self):
        product = make_product(self.tenant, selling_price=Decimal("100"))
        create_opening_stock(warehouse=self.warehouse, product=product, quantity=Decimal("50"))
        order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR", discount_amount=Decimal("300"),
            lines=[{"product": product, "quantity": Decimal("10"), "unit_price": Decimal("100")}],
        )
        confirm_sales_order(sales_order=order, confirmed_by=self.owner)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LARGE_DISCOUNT).exists())
        self.assertFalse(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LARGE_SALE).exists())

    def test_ordinary_sale_notifies_neither(self):
        product = make_product(self.tenant, selling_price=Decimal("50"))
        create_opening_stock(warehouse=self.warehouse, product=product, quantity=Decimal("10"))
        order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": product, "quantity": Decimal("2"), "unit_price": Decimal("50")}],
        )
        confirm_sales_order(sales_order=order, confirmed_by=self.owner)
        self.assertFalse(Notification.objects.filter(recipient=self.manager).exists())

    def test_sale_cancelled_notifies(self):
        product = make_product(self.tenant, selling_price=Decimal("50"))
        order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": product, "quantity": Decimal("1"), "unit_price": Decimal("50")}],
        )
        cancel_sales_order(sales_order=order, cancelled_by=self.owner)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.SALE_CANCELLED).exists())


class PaymentAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.finance_user = make_user("payment_alert_user")
        add_member(self.tenant, self.finance_user, role_codes=["ACCOUNTANT"])
        product = make_product(self.tenant, selling_price=Decimal("100"))
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, product, quantity=Decimal("1"), unit_price=Decimal("100"))
        self.payment = make_payment(self.tenant, self.sales_order)

    def test_payment_failure_notifies(self):
        txn = create_payment_transaction(
            payment=self.payment, transaction_type=TransactionType.PAYMENT,
            payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner,
        )
        mark_transaction_failed(transaction_obj=txn, failure_code="card_declined")
        self.assertTrue(Notification.objects.filter(recipient=self.finance_user, notification_type=NotificationType.PAYMENT_FAILED).exists())

    def test_payment_success_does_not_notify_failed(self):
        txn = create_payment_transaction(
            payment=self.payment, transaction_type=TransactionType.PAYMENT,
            payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner,
        )
        mark_transaction_success(transaction_obj=txn)
        self.assertFalse(Notification.objects.filter(recipient=self.finance_user, notification_type=NotificationType.PAYMENT_FAILED).exists())

    def test_refund_success_notifies_payment_refunded(self):
        txn = create_payment_transaction(
            payment=self.payment, transaction_type=TransactionType.PAYMENT,
            payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner,
        )
        txn = mark_transaction_success(transaction_obj=txn)  # returns a FRESH row — see test_signals_purchasing.py's own note
        refund = create_payment_transaction(
            payment=self.payment, transaction_type=TransactionType.REFUND,
            payment_method=system_cash_method(), amount=Decimal("100"), created_by=self.owner, refund_of=txn,
        )
        mark_transaction_success(transaction_obj=refund)
        self.assertTrue(Notification.objects.filter(recipient=self.finance_user, notification_type=NotificationType.PAYMENT_REFUNDED).exists())
