from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.expenses import expense_by_category, expense_summary
from apps.reports.selectors.returns import return_reasons_report, returns_summary

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business


class ReturnsReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def _fulfilled_paid_sale(self, quantity=Decimal("1")):
        from apps.payments.services import get_or_create_payment, process_payment
        from apps.payments.tests.factories import system_cash_method
        from apps.sales.services import create_sales_fulfillment, post_sales_fulfillment

        so = make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=quantity, actor=self.owner)
        line = so.lines.first()
        fulfillment = create_sales_fulfillment(tenant=self.tenant, sales_order=so, warehouse=self.warehouse, fulfilled_by=self.owner, lines=[{"sales_order_line": line, "quantity": line.quantity}])
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        so.refresh_from_db()
        payment = get_or_create_payment(tenant=self.tenant, sales_order=so, created_by=self.owner)
        process_payment(payment=payment, payment_method=system_cash_method(), amount=so.total_amount, created_by=self.owner)
        so.refresh_from_db()
        return so

    def _complete_return(self, so, quantity=Decimal("1")):
        from apps.returns.services import add_return_line, approve_return, complete_return, create_sales_return, receive_return, submit_return
        from apps.returns.tests.factories import system_damaged_reason

        line = so.lines.first()
        sales_return = create_sales_return(tenant=self.tenant, sales_order=so, warehouse=self.warehouse, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=line, quantity=quantity, reason=system_damaged_reason())
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)
        sales_return = approve_return(sales_return=sales_return, approved_by=self.owner)
        sales_return = receive_return(sales_return=sales_return, received_by=self.owner)
        return complete_return(sales_return=sales_return, actor=self.owner)

    def test_returns_summary_matches_source(self):
        so = self._fulfilled_paid_sale()
        self._complete_return(so)
        result = returns_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["return_orders"], 1)
        self.assertEqual(result["returned_value"], Decimal("100.0000"))
        self.assertEqual(result["return_rate_percent"], Decimal("100.00"))

    def test_return_reasons_report(self):
        so = self._fulfilled_paid_sale()
        self._complete_return(so)
        rows = return_reasons_report(tenant=self.tenant, period=self.period)
        self.assertEqual(rows[0]["reason_name"], "Damaged Item")
        self.assertEqual(rows[0]["percentage"], Decimal("100.00"))

    def test_no_returns_zero_division_safe(self):
        result = returns_summary(tenant=self.tenant, period=self.period)
        self.assertIsNone(result["return_rate_percent"])
        self.assertEqual(result["return_orders"], 0)


class ExpenseReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _paid_expense(self, amount=Decimal("100")):
        from apps.expenses.services import approve_expense, pay_expense, submit_expense
        from apps.expenses.tests.factories import make_expense

        expense = make_expense(self.tenant, self.business, subtotal=amount, created_by=self.owner)
        expense = submit_expense(expense=expense, actor=self.owner)
        expense = approve_expense(expense=expense, actor=self.owner, tenant=self.tenant)
        return pay_expense(expense=expense, actor=self.owner)

    def test_expense_summary_only_counts_paid(self):
        from apps.expenses.tests.factories import make_expense

        make_expense(self.tenant, self.business, subtotal=Decimal("50"), created_by=self.owner)  # stays DRAFT
        period = resolve_period(tenant=self.tenant, preset="custom", date_from=__import__("datetime").date(2026, 1, 1), date_to=__import__("datetime").date(2026, 1, 31))
        result = expense_summary(tenant=self.tenant, period=period)
        self.assertEqual(result["total_expenses"], Decimal("0"))  # DRAFT never counted

    def test_expense_by_category_matches_paid_expense(self):
        import datetime

        self._paid_expense(Decimal("75"))
        period = resolve_period(tenant=self.tenant, preset="custom", date_from=datetime.date(2026, 1, 1), date_to=datetime.date(2026, 1, 31))
        rows = expense_by_category(tenant=self.tenant, period=period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["total"], Decimal("75.0000"))
