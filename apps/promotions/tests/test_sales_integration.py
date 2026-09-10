"""
Sales integration (Phase 19 spec sections 44, 46, 66) — the confirm-time
signal is what actually applies a promotion's discount onto a real
SalesOrder/SalesOrderLine and records `PromotionUsage`. This exercises
the whole path through the PUBLIC `apps.sales` services, exactly as a
real caller would, never reaching into `apps.promotions` internals.
"""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.promotions.models import PromotionUsage
from apps.promotions.services import activate_promotion, delete_promotion
from apps.sales.services import add_sales_order_line, cancel_sales_order, confirm_sales_order, create_sales_order

from .factories import make_coupon, make_product, make_promotion, make_tenant_with_business


class SalesOrderPromotionIntegrationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.inventory.services import create_opening_stock
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, selling_price=Decimal("100"), status="active")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))

    def _order_with_line(self, quantity=Decimal("1"), coupon_code=""):
        so = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR", applied_coupon_code=coupon_code,
        )
        add_sales_order_line(sales_order=so, product=self.product, quantity=quantity)
        return so

    def test_automatic_promotion_applied_on_confirm(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)

        so = self._order_with_line()
        self.assertEqual(so.discount_amount, Decimal("0"))  # nothing applied yet — order is still DRAFT
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        so.refresh_from_db()

        line = so.lines.first()
        self.assertEqual(line.discount_amount, Decimal("10.0000"))
        self.assertEqual(so.total_amount, Decimal("90.0000"))
        usage = PromotionUsage.objects.get(sales_order=so, promotion=promo)
        self.assertEqual(usage.discount_amount, Decimal("10.0000"))
        self.assertEqual(usage.promotion_name_snapshot, promo.name)

    def test_coupon_promotion_requires_matching_code(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        make_coupon(promo, code="SAVE10")
        activate_promotion(promotion=promo, actor=self.owner)

        so_no_code = self._order_with_line()
        so_no_code = confirm_sales_order(sales_order=so_no_code, confirmed_by=self.owner)
        so_no_code.refresh_from_db()
        self.assertEqual(so_no_code.discount_amount, Decimal("0"))
        self.assertFalse(PromotionUsage.objects.filter(sales_order=so_no_code).exists())

        so_with_code = self._order_with_line(coupon_code="save10")
        so_with_code = confirm_sales_order(sales_order=so_with_code, confirmed_by=self.owner)
        so_with_code.refresh_from_db()
        line = so_with_code.lines.first()
        self.assertEqual(line.discount_amount, Decimal("10.0000"))

    def test_client_supplied_coupon_code_never_trusted_without_real_promotion(self):
        """A client typing a made-up code gets ignored entirely — no
        promotion exists for it, so nothing is applied (spec section 2)."""
        so = self._order_with_line(coupon_code="TOTALLY-MADE-UP")
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        so.refresh_from_db()
        self.assertEqual(so.discount_amount, Decimal("0"))
        self.assertFalse(PromotionUsage.objects.exists())

    def test_manual_discount_and_promotion_discount_coexist(self):
        """The pre-existing Phase 12 manual discount_amount (already
        permission-gated at the view layer) is untouched — promotion
        discount is added ON TOP, never overwriting it (see
        services/usage.py's own docstring on this decision)."""
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)

        so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR")
        add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"), discount_amount=Decimal("5"))
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        so.refresh_from_db()
        line = so.lines.first()
        # 5 (manual) + 10 (10% promo of the $100 gross subtotal) = 15
        self.assertEqual(line.discount_amount, Decimal("15.0000"))

    def test_usage_reversed_on_cancel(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), usage_limit=5)
        activate_promotion(promotion=promo, actor=self.owner)

        so = self._order_with_line()
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        promo.refresh_from_db()
        self.assertEqual(promo.usage_count, 1)

        cancel_sales_order(sales_order=so, cancelled_by=self.owner)
        promo.refresh_from_db()
        self.assertEqual(promo.usage_count, 0)
        usage = PromotionUsage.objects.get(sales_order=so, promotion=promo)
        self.assertTrue(usage.is_reversed)
        self.assertIsNotNone(usage.reversed_at)

    def test_repeated_confirm_signal_does_not_double_apply(self):
        """Idempotency (spec section 33) — a second post_save on an
        already-CONFIRMED order (e.g. an unrelated notes edit) must never
        add a second discount."""
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)

        so = self._order_with_line()
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        so.refresh_from_db()
        first_discount = so.lines.first().discount_amount

        so.internal_notes = "an unrelated edit"
        so.save(update_fields=["internal_notes", "updated_at"])
        so.refresh_from_db()

        self.assertEqual(so.lines.first().discount_amount, first_discount)
        self.assertEqual(PromotionUsage.objects.filter(sales_order=so, promotion=promo).count(), 1)

    def test_delete_blocked_once_promotion_has_been_used(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)
        so = self._order_with_line()
        confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        self.assertTrue(PromotionUsage.objects.filter(promotion=promo).exists())
        with self.assertRaises(ApplicationError):
            delete_promotion(promotion=promo)

    def test_zero_promotions_configured_is_a_complete_no_op(self):
        """Regression guard: a tenant with NO promotions at all (every
        pre-Phase-19 test tenant) sees exactly the pre-Phase-19 behavior."""
        so = self._order_with_line()
        so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
        so.refresh_from_db()
        self.assertEqual(so.discount_amount, Decimal("0"))
        self.assertEqual(so.total_amount, Decimal("100.0000"))
        self.assertFalse(PromotionUsage.objects.exists())
