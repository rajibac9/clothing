"""
Usage limit enforcement (Phase 19 spec sections 30-31) — both the
unlocked, advisory pre-check in `evaluate_promotions()` and the
authoritative, `select_for_update()`-guarded re-check in
`services/usage.py` are exercised here.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.promotions.models import PromotionUsage
from apps.promotions.services import activate_promotion, evaluate_promotions
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_order

from .factories import make_customer, make_product, make_promotion, make_tenant_with_business


class UsageLimitTests(TestCase):
    def setUp(self):
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, selling_price=Decimal("100"), status="active")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))

    def _confirm_order(self, customer=None):
        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR", customer=customer)
        add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"))
        return confirm_sales_order(sales_order=so, confirmed_by=self.owner)

    def test_total_usage_limit_enforced(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), usage_limit=2)
        activate_promotion(promotion=promo, actor=self.owner)

        for _ in range(2):
            self._confirm_order()
        promo.refresh_from_db()
        self.assertEqual(promo.usage_count, 2)

        # A third order gets NO discount — the promotion is exhausted.
        third = self._confirm_order()
        third.refresh_from_db()
        self.assertEqual(third.discount_amount, Decimal("0"))
        self.assertEqual(third.lines.first().discount_amount, Decimal("0"))
        self.assertEqual(PromotionUsage.objects.filter(promotion=promo).count(), 2)

    def test_per_customer_usage_limit_enforced(self):
        customer = make_customer(self.tenant)
        other_customer = make_customer(self.tenant, first_name="Other")
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), usage_limit_per_customer=1)
        activate_promotion(promotion=promo, actor=self.owner)

        first = self._confirm_order(customer=customer)
        first.refresh_from_db()
        self.assertEqual(first.lines.first().discount_amount, Decimal("10.0000"))

        second = self._confirm_order(customer=customer)
        second.refresh_from_db()
        self.assertEqual(second.lines.first().discount_amount, Decimal("0"))

        # A DIFFERENT customer is unaffected by the first customer's usage.
        third = self._confirm_order(customer=other_customer)
        third.refresh_from_db()
        self.assertEqual(third.lines.first().discount_amount, Decimal("10.0000"))

    def test_evaluate_promotions_pre_check_reflects_usage_count(self):
        from apps.promotions.services.engine import EligibilityLine

        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), usage_limit=1)
        activate_promotion(promotion=promo, actor=self.owner)
        self._confirm_order()
        promo.refresh_from_db()

        line = EligibilityLine(key="1", product=self.product, variant=None, quantity=Decimal("1"), line_subtotal=Decimal("100"))
        result = evaluate_promotions(business=self.business, lines=[line], currency="NPR")
        self.assertEqual(result.applied, [])
        self.assertEqual(len(result.rejected), 1)
        self.assertIn("usage limit", result.rejected[0].reason.lower())
