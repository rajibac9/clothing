from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.promotions import coupon_report, promotion_report

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business


class PromotionReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def _active_promotion(self, **fields):
        from django.utils import timezone

        from apps.promotions.services import activate_promotion, create_promotion

        promo = create_promotion(
            tenant=self.tenant, business=self.business, name="10 Off", promotion_type="percentage_discount",
            percentage=Decimal("10"), currency="NPR", start_at=timezone.now() - __import__("datetime").timedelta(days=1), **fields,
        )
        return activate_promotion(promotion=promo, actor=self.owner)

    def test_promotion_report_reflects_real_usage(self):
        promo = self._active_promotion()
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner)
        rows = promotion_report(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["promotion_id"], promo.public_id)
        self.assertEqual(rows[0]["uses"], 1)
        self.assertEqual(rows[0]["discount_given"], Decimal("10.0000"))

    def test_coupon_report(self):
        promo = self._active_promotion()
        from apps.promotions.services import create_coupon

        create_coupon(promotion=promo, code="SAVE10")
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner, applied_coupon_code="save10")
        rows = coupon_report(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["coupon_code"], "SAVE10")

    def test_no_promotions_empty(self):
        self.assertEqual(promotion_report(tenant=self.tenant, period=self.period), [])
