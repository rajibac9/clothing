"""
Phase 17 spec sections 18-25, 41, 47 — automatic posting for all 6
source types, and duplicate-posting protection for each.
"""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.accounting.models import JournalEntryStatus, JournalSourceType
from apps.accounting.services import (
    post_expense_to_accounting,
    post_payment_to_accounting,
    post_purchase_to_accounting,
    post_refund_to_accounting,
    post_return_to_accounting,
    post_sale_to_accounting,
)
from apps.accounting.models import JournalEntry
from apps.inventory.services import create_opening_stock
from apps.payments.services import create_refund, get_or_create_payment, process_payment, process_refund
from apps.products.tests.factories import make_product
from apps.purchasing.services import post_goods_receipt
from apps.returns.services import add_return_line as add_return_line_svc
from apps.returns.services import approve_return, complete_return, create_sales_return, receive_return, submit_return
from apps.returns.tests.factories import system_damaged_reason
from apps.sales.services import confirm_sales_order, create_sales_fulfillment, create_sales_order, post_sales_fulfillment

from .factories import make_full_accounting_setup, system_cash_method


class SalePostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, sku="ACC-SALE-1", cost_price=Decimal("6"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))

    def _make_fulfillment(self, quantity=Decimal("5"), unit_price=Decimal("20")):
        sales_order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": self.product, "quantity": quantity, "unit_price": unit_price, "price_override_reason": "test"}],
            created_by=self.owner,
        )
        sales_order = confirm_sales_order(sales_order=sales_order, confirmed_by=self.owner)
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=sales_order, warehouse=self.warehouse, fulfilled_by=self.owner,
            lines=[{"sales_order_line": line, "quantity": line.quantity} for line in sales_order.lines.all()],
        )
        return post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)

    def test_sale_posting_creates_balanced_journal(self):
        fulfillment = self._make_fulfillment()
        entry = post_sale_to_accounting(fulfillment)
        self.assertEqual(entry.status, JournalEntryStatus.POSTED)
        self.assertEqual(entry.source_type, JournalSourceType.SALE)
        total_debit = sum((l.debit for l in entry.lines.all()), Decimal("0"))
        total_credit = sum((l.credit for l in entry.lines.all()), Decimal("0"))
        self.assertEqual(total_debit, total_credit)

    def test_sale_posting_debits_ar_credits_revenue(self):
        fulfillment = self._make_fulfillment(quantity=Decimal("5"), unit_price=Decimal("20"))
        entry = post_sale_to_accounting(fulfillment)
        ar_line = entry.lines.get(account=self.accounts["ar"])
        revenue_line = entry.lines.get(account=self.accounts["revenue"])
        self.assertEqual(ar_line.debit, Decimal("100.0000"))
        self.assertEqual(revenue_line.credit, Decimal("100.0000"))

    def test_sale_posting_includes_cogs(self):
        fulfillment = self._make_fulfillment(quantity=Decimal("5"), unit_price=Decimal("20"))
        entry = post_sale_to_accounting(fulfillment)
        cogs_line = entry.lines.get(account=self.accounts["cogs"])
        inventory_line = entry.lines.get(account=self.accounts["inventory"])
        self.assertEqual(cogs_line.debit, Decimal("30.0000"))  # 5 * 6
        self.assertEqual(inventory_line.credit, Decimal("30.0000"))

    def test_duplicate_sale_posting_is_idempotent(self):
        fulfillment = self._make_fulfillment()
        entry1 = post_sale_to_accounting(fulfillment)
        entry2 = post_sale_to_accounting(fulfillment)
        self.assertEqual(entry1.pk, entry2.pk)
        self.assertEqual(JournalEntry.objects.filter(source_type=JournalSourceType.SALE).count(), 1)

    def test_cannot_post_unposted_fulfillment(self):
        sales_order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": self.product, "quantity": Decimal("1"), "unit_price": Decimal("20"), "price_override_reason": "t"}],
        )
        sales_order = confirm_sales_order(sales_order=sales_order, confirmed_by=self.owner)
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=sales_order, warehouse=self.warehouse,
            lines=[{"sales_order_line": line, "quantity": line.quantity} for line in sales_order.lines.all()],
        )
        with self.assertRaises(ApplicationError):
            post_sale_to_accounting(fulfillment)


class PaymentPostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, sku="ACC-PAY-1")
        self.sales_order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": self.product, "quantity": Decimal("1"), "unit_price": Decimal("50"), "price_override_reason": "t"}],
        )
        self.payment = get_or_create_payment(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)

    def test_successful_payment_posts_debit_cash_credit_ar(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        entry = post_payment_to_accounting(txn)
        cash_line = entry.lines.get(account=self.accounts["cash"])
        ar_line = entry.lines.get(account=self.accounts["ar"])
        self.assertEqual(cash_line.debit, Decimal("50.0000"))
        self.assertEqual(ar_line.credit, Decimal("50.0000"))

    def test_duplicate_payment_posting_is_idempotent(self):
        txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)
        e1 = post_payment_to_accounting(txn)
        e2 = post_payment_to_accounting(txn)
        self.assertEqual(e1.pk, e2.pk)

    def test_failed_transaction_cannot_post(self):
        from apps.payments.services import create_payment_transaction, mark_transaction_failed
        from apps.payments.models import TransactionType

        txn = create_payment_transaction(payment=self.payment, transaction_type=TransactionType.PAYMENT, payment_method=system_cash_method(), amount=Decimal("50"))
        txn = mark_transaction_failed(transaction_obj=txn, failure_code="X", failure_message="declined")
        with self.assertRaises(ApplicationError):
            post_payment_to_accounting(txn)


class RefundPostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, sku="ACC-REF-1")
        self.sales_order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": self.product, "quantity": Decimal("1"), "unit_price": Decimal("50"), "price_override_reason": "t"}],
        )
        self.payment = get_or_create_payment(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        self.payment_txn = process_payment(payment=self.payment, payment_method=system_cash_method(), amount=Decimal("50"), created_by=self.owner)

    def test_successful_refund_posts_debit_ar_credit_cash(self):
        refund_txn = create_refund(original_transaction=self.payment_txn, amount=Decimal("50"), created_by=self.owner)
        refund_txn = process_refund(refund_transaction=refund_txn)
        entry = post_refund_to_accounting(refund_txn)
        ar_line = entry.lines.get(account=self.accounts["ar"])
        cash_line = entry.lines.get(account=self.accounts["cash"])
        self.assertEqual(ar_line.debit, Decimal("50.0000"))
        self.assertEqual(cash_line.credit, Decimal("50.0000"))

    def test_duplicate_refund_posting_is_idempotent(self):
        refund_txn = create_refund(original_transaction=self.payment_txn, amount=Decimal("50"), created_by=self.owner)
        refund_txn = process_refund(refund_transaction=refund_txn)
        e1 = post_refund_to_accounting(refund_txn)
        e2 = post_refund_to_accounting(refund_txn)
        self.assertEqual(e1.pk, e2.pk)


class ExpensePostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()

    def _make_paid_expense(self):
        from apps.expenses.services import approve_expense, create_expense, pay_expense, submit_expense
        from apps.expenses.tests.factories import make_category

        category = make_category(self.tenant)
        expense = create_expense(
            tenant=self.tenant, business=self.business, category=category, expense_date="2026-01-15",
            subtotal=Decimal("200"), currency="NPR", created_by=self.owner,
        )
        expense = submit_expense(expense=expense, actor=self.owner)
        expense = approve_expense(expense=expense, actor=self.owner, tenant=self.tenant)
        return pay_expense(expense=expense, actor=self.owner, payment_method=system_cash_method())

    def test_expense_posting_debits_expense_credits_cash(self):
        expense = self._make_paid_expense()
        entry = post_expense_to_accounting(expense)
        expense_line = entry.lines.get(account=self.accounts["expense_default"])
        cash_line = entry.lines.get(account=self.accounts["cash"])
        self.assertEqual(expense_line.debit, Decimal("200.0000"))
        self.assertEqual(cash_line.credit, Decimal("200.0000"))

    def test_draft_expense_cannot_post(self):
        from apps.expenses.services import create_expense
        from apps.expenses.tests.factories import make_category

        category = make_category(self.tenant)
        expense = create_expense(
            tenant=self.tenant, business=self.business, category=category, expense_date="2026-01-15",
            subtotal=Decimal("50"), currency="NPR", created_by=self.owner,
        )
        with self.assertRaises(ApplicationError):
            post_expense_to_accounting(expense)

    def test_duplicate_expense_posting_is_idempotent(self):
        expense = self._make_paid_expense()
        e1 = post_expense_to_accounting(expense)
        e2 = post_expense_to_accounting(expense)
        self.assertEqual(e1.pk, e2.pk)


class PurchasePostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()

    def _make_posted_receipt(self):
        from apps.purchasing.services import approve_purchase_order, send_purchase_order, submit_purchase_order
        from apps.purchasing.tests.factories import make_goods_receipt, make_po_with_line
        from apps.suppliers.tests.factories import make_supplier
        from apps.warehouses.tests.factories import make_warehouse

        warehouse = make_warehouse(self.business)
        supplier = make_supplier(self.tenant)
        product = make_product(self.tenant, sku="ACC-PUR-1")
        po, line = make_po_with_line(self.tenant, supplier, warehouse, product, quantity=Decimal("10"), unit_cost=Decimal("8"))
        po = submit_purchase_order(purchase_order=po, submitted_by=self.owner)
        po = approve_purchase_order(purchase_order=po, approved_by=self.owner)
        po = send_purchase_order(purchase_order=po, sent_by=self.owner)
        receipt = make_goods_receipt(self.tenant, po, lines=[{"purchase_order_line": line, "quantity": Decimal("10")}])
        return post_goods_receipt(receipt=receipt, posted_by=self.owner)

    def test_purchase_posting_debits_inventory_credits_ap(self):
        receipt = self._make_posted_receipt()
        entry = post_purchase_to_accounting(receipt)
        inventory_line = entry.lines.get(account=self.accounts["inventory"])
        ap_line = entry.lines.get(account=self.accounts["ap"])
        self.assertEqual(inventory_line.debit, Decimal("80.0000"))  # 10 * 8
        self.assertEqual(ap_line.credit, Decimal("80.0000"))

    def test_duplicate_purchase_posting_is_idempotent(self):
        receipt = self._make_posted_receipt()
        e1 = post_purchase_to_accounting(receipt)
        e2 = post_purchase_to_accounting(receipt)
        self.assertEqual(e1.pk, e2.pk)


class ReturnPostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, sku="ACC-RET-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("50"))
        sales_order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": self.product, "quantity": Decimal("5"), "unit_price": Decimal("20"), "price_override_reason": "t"}],
        )
        sales_order = confirm_sales_order(sales_order=sales_order, confirmed_by=self.owner)
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=sales_order, warehouse=self.warehouse,
            lines=[{"sales_order_line": line, "quantity": line.quantity} for line in sales_order.lines.all()],
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        sales_order.refresh_from_db()
        self.sales_order = sales_order
        self.so_line = sales_order.lines.first()

        payment = get_or_create_payment(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        process_payment(payment=payment, payment_method=system_cash_method(), amount=self.sales_order.total_amount, created_by=self.owner)

    def _make_completed_return(self, quantity=Decimal("2")):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line_svc(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=quantity, is_restockable=True)
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)
        sales_return = approve_return(sales_return=sales_return, approved_by=self.owner)
        sales_return = receive_return(sales_return=sales_return, received_by=self.owner)
        return complete_return(sales_return=sales_return, actor=self.owner)

    def test_return_posting_debits_sales_returns_credits_ar(self):
        sales_return = self._make_completed_return(quantity=Decimal("2"))
        entry = post_return_to_accounting(sales_return)
        returns_line = entry.lines.get(account=self.accounts["sales_returns"])
        ar_line = entry.lines.get(account=self.accounts["ar"])
        self.assertEqual(returns_line.debit, Decimal("40.0000"))  # 2 * 20
        self.assertEqual(ar_line.credit, Decimal("40.0000"))

    def test_duplicate_return_posting_is_idempotent(self):
        sales_return = self._make_completed_return()
        e1 = post_return_to_accounting(sales_return)
        e2 = post_return_to_accounting(sales_return)
        self.assertEqual(e1.pk, e2.pk)
