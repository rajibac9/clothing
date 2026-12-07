"""
Returns integration (Phase 20 spec sections 34-37, 55). Exercises the
whole path through the PUBLIC apps.returns services.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.loyalty.models import LoyaltyPointTransaction, PointTransactionType
from apps.payments.services import get_or_create_payment, process_payment
from apps.payments.tests.factories import system_cash_method
from apps.returns.services import add_return_line, approve_return, complete_return, create_sales_return, receive_return, submit_return
from apps.returns.tests.factories import system_damaged_reason
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_fulfillment, create_sales_order, post_sales_fulfillment

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_product, make_tenant_with_business


class ReturnLoyaltyReversalTests(TestCase):
    def setUp(self):
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.warehouse = make_warehouse(self.business)
        self.program = make_loyalty_program(self.tenant, self.business, points_per_currency_unit=Decimal("1"))
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def _sell_and_fulfil(self, product, quantity=Decimal("1")):
        create_opening_stock(warehouse=self.warehouse, product=product, quantity=Decimal("100"))
        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", customer=self.customer)
        add_sales_order_line(sales_order=so, product=product, quantity=quantity)
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        line = so.lines.first()
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=so, warehouse=self.warehouse, fulfilled_by=self.owner,
            lines=[{"sales_order_line": line, "quantity": line.quantity}],
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        so.refresh_from_db()
        payment = get_or_create_payment(tenant=self.tenant, sales_order=so, created_by=self.owner)
        process_payment(payment=payment, payment_method=system_cash_method(), amount=so.total_amount, created_by=self.owner)
        so.refresh_from_db()
        return so

    def _return_full_line(self, sales_order, quantity=None):
        line = sales_order.lines.first()
        sales_return = create_sales_return(tenant=self.tenant, sales_order=sales_order, warehouse=self.warehouse, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=line, quantity=quantity or line.quantity, reason=system_damaged_reason())
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)
        sales_return = approve_return(sales_return=sales_return, approved_by=self.owner)
        sales_return = receive_return(sales_return=sales_return, received_by=self.owner)
        return complete_return(sales_return=sales_return, actor=self.owner)

    def test_full_return_reverses_all_earned_points(self):
        product = make_product(self.tenant, selling_price=Decimal("100"))
        so = self._sell_and_fulfil(product)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)

        self._return_full_line(so)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)
        self.assertEqual(self.account.lifetime_points_earned, 0)
        reversal = LoyaltyPointTransaction.objects.get(loyalty_account=self.account, transaction_type=PointTransactionType.REVERSAL)
        self.assertEqual(reversal.points, -100)

    def test_partial_return_reverses_proportional_points(self):
        product = make_product(self.tenant, selling_price=Decimal("100"))
        so = self._sell_and_fulfil(product, quantity=Decimal("3"))  # $300 sale -> 300 points
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 300)

        self._return_full_line(so, quantity=Decimal("1"))  # returns 1 of 3 units -> $100 of $300
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 200)

    def test_multiple_partial_returns_never_exceed_original_earned(self):
        product = make_product(self.tenant, selling_price=Decimal("100"))
        so = self._sell_and_fulfil(product, quantity=Decimal("2"))  # 200 points
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 200)

        self._return_full_line(so, quantity=Decimal("1"))
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)

        so.refresh_from_db()
        remaining_line = so.lines.first()
        # Return the SECOND (and last) unit in a SEPARATE return transaction.
        sales_return2 = create_sales_return(tenant=self.tenant, sales_order=so, warehouse=self.warehouse, created_by=self.owner)
        add_return_line(sales_return=sales_return2, sales_order_line=remaining_line, quantity=Decimal("1"), reason=system_damaged_reason())
        sales_return2 = submit_return(sales_return=sales_return2, actor=self.owner)
        sales_return2 = approve_return(sales_return=sales_return2, approved_by=self.owner)
        sales_return2 = receive_return(sales_return=sales_return2, received_by=self.owner)
        complete_return(sales_return=sales_return2, actor=self.owner)

        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)
        # Total reversed across BOTH returns must never exceed the original 200 earned.
        total_reversed = -sum(
            LoyaltyPointTransaction.objects.filter(loyalty_account=self.account, transaction_type=PointTransactionType.REVERSAL).values_list("points", flat=True)
        )
        self.assertEqual(total_reversed, 200)

    def test_return_of_sale_with_no_loyalty_account_is_a_no_op(self):
        other_customer = make_customer(self.tenant, first_name="NoLoyalty")
        product = make_product(self.tenant, selling_price=Decimal("50"))
        create_opening_stock(warehouse=self.warehouse, product=product, quantity=Decimal("100"))
        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", customer=other_customer)
        add_sales_order_line(sales_order=so, product=product, quantity=Decimal("1"))
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        line = so.lines.first()
        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=so, warehouse=self.warehouse, fulfilled_by=self.owner,
            lines=[{"sales_order_line": line, "quantity": line.quantity}],
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        so.refresh_from_db()
        payment = get_or_create_payment(tenant=self.tenant, sales_order=so, created_by=self.owner)
        process_payment(payment=payment, payment_method=system_cash_method(), amount=so.total_amount, created_by=self.owner)
        so.refresh_from_db()
        # Should not raise even though no loyalty account/earning ever existed.
        self._return_full_line(so)
        self.assertFalse(LoyaltyPointTransaction.objects.filter(reference_id=str(so.pk)).exists())
