"""
POS integration (Phase 20 spec section 25) — the SAME Loyalty Engine,
reached through the existing checkout_pos_cart -> confirm_sales_order
path. No POSLoyalty/POSPoints model exists.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.loyalty.models import LoyaltyPointTransaction
from apps.loyalty.services import adjust_points
from apps.pos.services import add_cart_item, checkout_pos_cart, create_cart, create_register, open_session

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_product, make_tenant_with_business


class POSLoyaltyIntegrationTests(TestCase):
    def setUp(self):
        from apps.branches.tests.factories import make_branch
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.branch = make_branch(self.business)
        self.warehouse = make_warehouse(self.business, branch=self.branch)
        self.register = create_register(business=self.business, branch=self.branch, warehouse=self.warehouse, name="Register 1", code="REG-01")
        self.product = make_product(self.tenant, selling_price=Decimal("100"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))
        self.program = make_loyalty_program(self.tenant, self.business, points_per_currency_unit=Decimal("1"))
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        self.session = open_session(tenant=self.tenant, register=self.register, cashier=self.owner, opening_cash=Decimal("0"))

    def test_pos_checkout_earns_points_for_identified_customer(self):
        cart = create_cart(tenant=self.tenant, session=self.session, customer=self.customer, created_by=self.owner)
        add_cart_item(cart=cart, product=self.product, quantity=Decimal("1"))
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner)

        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)
        self.assertTrue(LoyaltyPointTransaction.objects.filter(loyalty_account=self.account, reference_id=str(sales_order.pk)).exists())

    def test_pos_checkout_walk_in_customer_earns_nothing(self):
        cart = create_cart(tenant=self.tenant, session=self.session, created_by=self.owner)  # no customer — walk-in
        add_cart_item(cart=cart, product=self.product, quantity=Decimal("1"))
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner)

        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)
        self.assertFalse(LoyaltyPointTransaction.objects.filter(reference_id=str(sales_order.pk)).exists())

    def test_pos_redemption_reduces_balance_and_caller_applies_discount(self):
        """Loyalty computes/validates the redemption value and posts the
        ledger row; applying it onto the cart's own existing
        discount_amount (already permission-gated) is the caller's job —
        see services/redemption.py's own documented integration boundary."""
        from apps.loyalty.services import redeem_points

        adjust_points(account=self.account, points=1000, reason="seed", actor=self.owner)
        self.account.refresh_from_db()

        cart = create_cart(tenant=self.tenant, session=self.session, customer=self.customer, created_by=self.owner)
        add_cart_item(cart=cart, product=self.product, quantity=Decimal("1"))

        txn, redemption_value = redeem_points(account=self.account, program=self.program, points=200, actor=self.owner)
        self.assertEqual(redemption_value, Decimal("2.0000"))
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 800)
