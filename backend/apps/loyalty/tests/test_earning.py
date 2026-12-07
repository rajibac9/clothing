"""
Sales/POS earning integration (Phase 20 spec sections 20-25, 54, 67).
Exercises the whole path through the PUBLIC apps.sales services, exactly
as a real caller would — never reaching into apps.loyalty internals for
the earning trigger itself.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.loyalty.models import LoyaltyPointTransaction, PointTransactionType
from apps.loyalty.services import calculate_points_earned, calculate_qualifying_spend
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_order

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_loyalty_tier, make_product, make_tenant_with_business


class SalesEarningIntegrationTests(TestCase):
    def setUp(self):
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, selling_price=Decimal("100"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))
        self.program = make_loyalty_program(self.tenant, self.business, points_per_currency_unit=Decimal("1"))
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def _confirm_order(self, quantity=Decimal("1"), customer=None, discount_amount=Decimal("0")):
        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", customer=customer if customer is not None else self.customer)
        add_sales_order_line(sales_order=so, product=self.product, quantity=quantity, discount_amount=discount_amount)
        return confirm_sales_order(sales_order=so, confirmed_by=self.owner)

    def test_hundred_dollar_purchase_earns_hundred_points(self):
        so = self._confirm_order()
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)
        self.assertEqual(self.account.lifetime_points_earned, 100)
        txn = LoyaltyPointTransaction.objects.get(loyalty_account=self.account, reference_id=str(so.pk))
        self.assertEqual(txn.transaction_type, PointTransactionType.EARN)
        self.assertEqual(txn.points, 100)
        self.assertEqual(txn.source_amount, Decimal("100"))

    def test_discounted_sale_earns_on_discounted_amount(self):
        self._confirm_order(discount_amount=Decimal("20"))
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 80)

    def test_tier_multiplier_applied(self):
        gold = make_loyalty_tier(self.program, name="Gold", code="GOLD", minimum_lifetime_points=0, points_multiplier=Decimal("1.5"))
        self.account.current_tier = gold
        self.account.save(update_fields=["current_tier"])
        self._confirm_order()
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 150)

    def test_customer_without_loyalty_account_earns_nothing(self):
        other_customer = make_customer(self.tenant, first_name="NoLoyalty")
        so = self._confirm_order(customer=other_customer)
        self.assertFalse(LoyaltyPointTransaction.objects.filter(reference_id=str(so.pk)).exists())

    def test_anonymous_sale_earns_nothing(self):
        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR")
        add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"))
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        self.assertFalse(LoyaltyPointTransaction.objects.filter(reference_id=str(so.pk)).exists())

    def test_inactive_account_earns_nothing(self):
        from apps.loyalty.services import suspend_loyalty_account

        suspend_loyalty_account(account=self.account, actor=self.owner)
        so = self._confirm_order()
        self.assertFalse(LoyaltyPointTransaction.objects.filter(reference_id=str(so.pk)).exists())

    def test_wrong_tenant_program_never_matched(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, business2 = make_tenant_with_owner_and_business()
        # A program in a totally different tenant/business must never be
        # picked up for this sale — proven implicitly since
        # default_active_program() is scoped to `self.business` only.
        make_loyalty_program(_t2, business2, code="OTHERTENANT")
        so = self._confirm_order()
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)  # earned from ITS OWN business's program only

    def test_repeated_confirm_signal_does_not_double_earn(self):
        so = self._confirm_order()
        so.internal_notes = "unrelated edit"
        so.save(update_fields=["internal_notes", "updated_at"])
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)
        self.assertEqual(LoyaltyPointTransaction.objects.filter(loyalty_account=self.account, reference_id=str(so.pk)).count(), 1)

    def test_calculate_qualifying_spend_excludes_tax(self):
        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", customer=self.customer)
        add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"), tax_amount=Decimal("13"))
        lines = list(so.lines.all())
        self.assertEqual(calculate_qualifying_spend(lines), Decimal("100"))  # tax excluded

    def test_calculate_points_earned_zero_division_safety(self):
        self.assertEqual(calculate_points_earned(program=self.program, qualifying_spend=Decimal("0")), 0)
