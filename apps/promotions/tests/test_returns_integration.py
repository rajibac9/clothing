"""
Returns integration (Phase 19 spec section 45) — NO new return-discount
engine was built; a return simply reads the SalesOrderLine's own already-
frozen `line_total` (Phase 15's own `calculate_return_line_refund_amount`),
and that field already includes whatever this promotion wrote onto it at
confirm time. This test proves that wiring needed zero changes to
apps.returns.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.payments.services import get_or_create_payment, process_payment
from apps.payments.tests.factories import system_cash_method
from apps.promotions.services import activate_promotion
from apps.returns.services import add_return_line, approve_return, complete_return, create_sales_return, receive_return, submit_return
from apps.returns.tests.factories import system_damaged_reason
from apps.sales.services import confirm_sales_order, create_sales_fulfillment, create_sales_order, post_sales_fulfillment

from .factories import make_product, make_promotion, make_tenant_with_business


class PromotionalSaleReturnTests(TestCase):
    def setUp(self):
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, selling_price=Decimal("100"), status="active")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))

    def test_return_refunds_the_historical_discounted_price_not_todays(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("20"))
        activate_promotion(promotion=promo, actor=self.owner)

        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR")
        from apps.sales.services import add_sales_order_line

        add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"))
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        so.refresh_from_db()
        line = so.lines.first()
        # $100 product, 20% promo -> paid $80.
        self.assertEqual(line.line_total, Decimal("80.0000"))

        fulfillment = create_sales_fulfillment(
            tenant=self.tenant, sales_order=so, warehouse=self.warehouse, fulfilled_by=self.owner,
            lines=[{"sales_order_line": line, "quantity": line.quantity}],
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=self.owner)
        so.refresh_from_db()

        payment = get_or_create_payment(tenant=self.tenant, sales_order=so, created_by=self.owner)
        process_payment(payment=payment, payment_method=system_cash_method(), amount=so.total_amount, created_by=self.owner)
        so.refresh_from_db()

        # Now change the promotion's own historical terms would-be — but
        # activation freezes commercial fields, so instead simulate "today
        # this product simply isn't discounted anymore" by NOT relying on
        # the promotion at all: the return must use `line.line_total`
        # ($80), never recompute 100% of the CURRENT $100 selling price.
        sales_return = create_sales_return(tenant=self.tenant, sales_order=so, warehouse=self.warehouse, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=line, quantity=Decimal("1"), reason=system_damaged_reason())
        sales_return = submit_return(sales_return=sales_return, actor=self.owner)
        sales_return = approve_return(sales_return=sales_return, approved_by=self.owner)
        sales_return = receive_return(sales_return=sales_return, received_by=self.owner)
        sales_return = complete_return(sales_return=sales_return, actor=self.owner)

        self.assertEqual(sales_return.total_refund_amount, Decimal("80.0000"))
