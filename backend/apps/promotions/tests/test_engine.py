import datetime
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from apps.promotions.models import ChannelScope
from apps.promotions.services import (
    activate_promotion,
    add_brand_target,
    add_branch_target,
    add_category_target,
    add_customer_group_target,
    add_customer_target,
    add_product_target,
    add_variant_target,
    evaluate_promotions,
)
from apps.promotions.services.engine import EligibilityLine

from .factories import (
    make_branch,
    make_brand,
    make_category,
    make_coupon,
    make_customer,
    make_customer_group,
    make_product,
    make_promotion,
    make_tenant_with_business,
)


def _line(key, product, quantity, unit_price, variant=None):
    return EligibilityLine(key=key, product=product, variant=variant, quantity=Decimal(quantity), line_subtotal=Decimal(quantity) * Decimal(unit_price))


class PercentageDiscountTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def _activate(self, **kwargs):
        promo = make_promotion(self.tenant, self.business, **kwargs)
        activate_promotion(promotion=promo, actor=self.owner)
        return promo

    def test_ten_percent_off(self):
        self._activate(percentage=Decimal("10"))
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("10.0000"))
        self.assertEqual(result.final_subtotal, Decimal("90.0000"))

    def test_maximum_discount_cap(self):
        self._activate(percentage=Decimal("50"), maximum_discount_amount=Decimal("30"))
        lines = [_line("1", self.product, 2, "100")]  # subtotal 200, 50% = 100, capped at 30
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("30"))

    def test_hundred_percent_allowed(self):
        self._activate(percentage=Decimal("100"))
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("100.0000"))
        self.assertEqual(result.final_subtotal, Decimal("0"))


class FixedDiscountTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def test_fixed_discount_applied(self):
        promo = make_promotion(self.tenant, self.business, promotion_type="fixed_amount_discount", fixed_amount=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("10"))

    def test_fixed_discount_never_exceeds_eligible_amount(self):
        promo = make_promotion(self.tenant, self.business, promotion_type="fixed_amount_discount", fixed_amount=Decimal("50"))
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "30")]  # $50 off a $30 line
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("30"))
        self.assertEqual(result.final_subtotal, Decimal("0"))
        self.assertGreaterEqual(result.final_subtotal, Decimal("0"))  # never negative


class TargetingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_specific_product_target_only_discounts_that_line(self):
        product_a = make_product(self.tenant, name="A", sku="SKU-A", selling_price=Decimal("100"))
        product_b = make_product(self.tenant, name="B", sku="SKU-B", selling_price=Decimal("100"))
        promo = make_promotion(self.tenant, self.business, target_scope="specific_products", percentage=Decimal("10"))
        add_product_target(promotion=promo, product=product_a)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("a", product_a, 1, "100"), _line("b", product_b, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("10.0000"))
        applied = result.applied[0]
        self.assertEqual(applied.line_discounts, {"a": Decimal("10.0000")})
        self.assertNotIn("b", applied.line_discounts)

    def test_specific_variant_target(self):
        from apps.products.tests.variant_factories import make_variant

        product = make_product(self.tenant, selling_price=Decimal("100"))
        variant = make_variant(product, sku="VAR-1")
        promo = make_promotion(self.tenant, self.business, target_scope="specific_variants", percentage=Decimal("20"))
        add_variant_target(promotion=promo, variant=variant)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("v", product, 1, "100", variant=variant)]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("20.0000"))

    def test_category_target(self):
        category = make_category(self.tenant)
        product = make_product(self.tenant, category=category, selling_price=Decimal("100"))
        promo = make_promotion(self.tenant, self.business, target_scope="specific_categories", percentage=Decimal("15"))
        add_category_target(promotion=promo, category=category)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("c", product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("15.0000"))

    def test_brand_target(self):
        brand = make_brand(self.tenant)
        product = make_product(self.tenant, brand=brand, selling_price=Decimal("100"))
        promo = make_promotion(self.tenant, self.business, target_scope="specific_brands", percentage=Decimal("15"))
        add_brand_target(promotion=promo, brand=brand)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("br", product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("15.0000"))

    def test_all_products_scope_covers_everything(self):
        product = make_product(self.tenant, selling_price=Decimal("50"))
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", product, 3, "50")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("15.0000"))

    def test_no_eligible_lines_rejected(self):
        product_a = make_product(self.tenant, name="A", sku="SKU-A2", selling_price=Decimal("100"))
        product_b = make_product(self.tenant, name="B", sku="SKU-B2", selling_price=Decimal("100"))
        promo = make_promotion(self.tenant, self.business, target_scope="specific_products", percentage=Decimal("10"))
        add_product_target(promotion=promo, product=product_a)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("b", product_b, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.applied, [])
        self.assertEqual(len(result.rejected), 1)


class CustomerTargetingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def test_all_customers_allows_anonymous(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, customer=None, currency="NPR")
        self.assertEqual(len(result.applied), 1)

    def test_specific_customer_requires_known_customer(self):
        customer = make_customer(self.tenant)
        promo = make_promotion(self.tenant, self.business, customer_scope="specific_customers", percentage=Decimal("10"))
        add_customer_target(promotion=promo, customer=customer)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("1", self.product, 1, "100")]
        anon_result = evaluate_promotions(business=self.business, lines=lines, customer=None, currency="NPR")
        self.assertEqual(anon_result.applied, [])

        other_customer = make_customer(self.tenant, first_name="Other")
        other_result = evaluate_promotions(business=self.business, lines=lines, customer=other_customer, currency="NPR")
        self.assertEqual(other_result.applied, [])

        match_result = evaluate_promotions(business=self.business, lines=lines, customer=customer, currency="NPR")
        self.assertEqual(len(match_result.applied), 1)

    def test_customer_group_targeting(self):
        group = make_customer_group(self.tenant)
        customer = make_customer(self.tenant, customer_group=group)
        promo = make_promotion(self.tenant, self.business, customer_scope="customer_group", percentage=Decimal("10"))
        add_customer_group_target(promotion=promo, customer_group=group)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, customer=customer, currency="NPR")
        self.assertEqual(len(result.applied), 1)

        no_group_customer = make_customer(self.tenant, first_name="NoGroup")
        result2 = evaluate_promotions(business=self.business, lines=lines, customer=no_group_customer, currency="NPR")
        self.assertEqual(result2.applied, [])


class MinimumConditionTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("50"))

    def test_minimum_order_amount(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), minimum_order_amount=Decimal("100"))
        activate_promotion(promotion=promo, actor=self.owner)
        below = [_line("1", self.product, 1, "50")]
        result = evaluate_promotions(business=self.business, lines=below, currency="NPR", order_subtotal=Decimal("50"))
        self.assertEqual(result.applied, [])
        above = [_line("1", self.product, 3, "50")]
        result2 = evaluate_promotions(business=self.business, lines=above, currency="NPR", order_subtotal=Decimal("150"))
        self.assertEqual(len(result2.applied), 1)

    def test_minimum_quantity_counts_only_eligible_items(self):
        product_a = make_product(self.tenant, name="A", sku="SKU-MQ-A", selling_price=Decimal("50"))
        product_b = make_product(self.tenant, name="B", sku="SKU-MQ-B", selling_price=Decimal("50"))
        promo = make_promotion(
            self.tenant, self.business, target_scope="specific_products", percentage=Decimal("10"), minimum_quantity=Decimal("3"),
        )
        add_product_target(promotion=promo, product=product_a)
        activate_promotion(promotion=promo, actor=self.owner)

        # 2 eligible + 5 ineligible = 7 total items, but only 2 are eligible -> below minimum_quantity(3)
        lines = [_line("a", product_a, 2, "50"), _line("b", product_b, 5, "50")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.applied, [])

        lines2 = [_line("a", product_a, 3, "50"), _line("b", product_b, 5, "50")]
        result2 = evaluate_promotions(business=self.business, lines=lines2, currency="NPR")
        self.assertEqual(len(result2.applied), 1)


class TimeWindowTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def test_before_start_not_eligible(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), start_at=timezone.now() + datetime.timedelta(days=1))
        activate_promotion(promotion=promo, actor=self.owner)
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(result.applied, [])

    def test_after_end_not_eligible(self):
        # Activate while still within the window, then let it lapse — the
        # eligibility QUERY (not a cron job) is what stops it applying,
        # per Promotion.computed_status's own documented design.
        promo = make_promotion(
            self.tenant, self.business, percentage=Decimal("10"),
            start_at=timezone.now() - datetime.timedelta(days=10), end_at=timezone.now() + datetime.timedelta(days=1),
        )
        activate_promotion(promotion=promo, actor=self.owner)
        promo.end_at = timezone.now() - datetime.timedelta(days=1)
        promo.save(update_fields=["end_at"])
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(result.applied, [])

    def test_within_window_eligible(self):
        promo = make_promotion(
            self.tenant, self.business, percentage=Decimal("10"),
            start_at=timezone.now() - datetime.timedelta(days=1), end_at=timezone.now() + datetime.timedelta(days=1),
        )
        activate_promotion(promotion=promo, actor=self.owner)
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(len(result.applied), 1)

    def test_paused_promotion_not_eligible(self):
        from apps.promotions.services import pause_promotion

        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)
        pause_promotion(promotion=promo, actor=self.owner)
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(result.applied, [])


class StackingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def _activate(self, **kwargs):
        promo = make_promotion(self.tenant, self.business, **kwargs)
        activate_promotion(promotion=promo, actor=self.owner)
        return promo

    def test_two_stackable_promotions_both_apply(self):
        self._activate(name="A", percentage=Decimal("10"), priority=100)
        self._activate(name="B", promotion_type="fixed_amount_discount", fixed_amount=Decimal("5"), priority=50)
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(len(result.applied), 2)
        self.assertEqual(result.total_discount, Decimal("15.0000"))

    def test_exclusive_promotion_blocks_others(self):
        self._activate(name="Exclusive VIP", percentage=Decimal("20"), priority=100, stacking_policy="exclusive")
        self._activate(name="Summer", promotion_type="fixed_amount_discount", fixed_amount=Decimal("5"), priority=50)
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(len(result.applied), 1)
        self.assertEqual(result.applied[0].promotion.name, "Exclusive VIP")
        self.assertEqual(len(result.rejected), 1)

    def test_exclusive_promotion_rejected_if_something_already_applied(self):
        self._activate(name="First", promotion_type="fixed_amount_discount", fixed_amount=Decimal("5"), priority=100)
        self._activate(name="Exclusive Second", percentage=Decimal("20"), priority=50, stacking_policy="exclusive")
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        applied_names = {a.promotion.name for a in result.applied}
        self.assertEqual(applied_names, {"First"})

    def test_priority_determines_evaluation_order(self):
        low = self._activate(name="Low", percentage=Decimal("5"), priority=1)
        high = self._activate(name="High", percentage=Decimal("5"), priority=100)
        result = evaluate_promotions(business=self.business, lines=[_line("1", self.product, 1, "100")], currency="NPR")
        self.assertEqual(result.applied[0].promotion.pk, high.pk)
        self.assertEqual(result.applied[1].promotion.pk, low.pk)


class BranchChannelCurrencyTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def test_branch_scope_restricts(self):
        allowed_branch = make_branch(self.business)
        other_branch = make_branch(self.business, code="OTHR")
        promo = make_promotion(self.tenant, self.business, branch_scope="specific_branches", percentage=Decimal("10"))
        add_branch_target(promotion=promo, branch=allowed_branch)
        activate_promotion(promotion=promo, actor=self.owner)

        lines = [_line("1", self.product, 1, "100")]
        blocked = evaluate_promotions(business=self.business, lines=lines, branch=other_branch, currency="NPR")
        self.assertEqual(blocked.applied, [])
        allowed = evaluate_promotions(business=self.business, lines=lines, branch=allowed_branch, currency="NPR")
        self.assertEqual(len(allowed.applied), 1)
        no_branch = evaluate_promotions(business=self.business, lines=lines, branch=None, currency="NPR")
        self.assertEqual(no_branch.applied, [])

    def test_channel_scope(self):
        promo = make_promotion(self.tenant, self.business, channel_scope="pos", percentage=Decimal("10"))
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        pos_result = evaluate_promotions(business=self.business, lines=lines, channel=ChannelScope.POS, currency="NPR")
        self.assertEqual(len(pos_result.applied), 1)
        sales_result = evaluate_promotions(business=self.business, lines=lines, channel=ChannelScope.SALES, currency="NPR")
        self.assertEqual(sales_result.applied, [])

    def test_currency_mismatch_rejected(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), currency="NPR")
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="USD")
        self.assertEqual(result.applied, [])


class CouponEligibilityTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def test_promotion_with_coupon_does_not_auto_apply(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        make_coupon(promo, code="NEEDCODE")
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        no_code = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(no_code.applied, [])
        with_code = evaluate_promotions(business=self.business, lines=lines, coupon_code="needcode", currency="NPR")
        self.assertEqual(len(with_code.applied), 1)

    def test_inactive_coupon_rejected(self):
        from apps.promotions.services import deactivate_coupon

        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        coupon = make_coupon(promo, code="OFFCODE")
        deactivate_coupon(coupon=coupon)
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, coupon_code="OFFCODE", currency="NPR")
        self.assertEqual(result.applied, [])

    def test_expired_coupon_rejected(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        make_coupon(promo, code="EXPIRED", expires_at=timezone.now() - datetime.timedelta(days=1))
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, coupon_code="EXPIRED", currency="NPR")
        self.assertEqual(result.applied, [])

    def test_wrong_coupon_code_rejected(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"))
        make_coupon(promo, code="RIGHTCODE")
        activate_promotion(promotion=promo, actor=self.owner)
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, coupon_code="WRONGCODE", currency="NPR")
        self.assertEqual(result.applied, [])


class PriceManipulationSecurityTests(TestCase):
    """Spec sections 2/78 — the engine never reads a client-supplied
    discount/final-price; it only ever reads server-resolved product
    prices and DB-stored promotion configuration."""

    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def test_no_promotions_means_zero_discount_regardless_of_input(self):
        lines = [_line("1", self.product, 1, "100")]
        result = evaluate_promotions(business=self.business, lines=lines, currency="NPR")
        self.assertEqual(result.total_discount, Decimal("0"))
        self.assertEqual(result.final_subtotal, Decimal("100"))

    def test_evaluate_promotions_has_no_client_discount_parameter(self):
        import inspect

        params = inspect.signature(evaluate_promotions).parameters
        self.assertNotIn("discount_amount", params)
        self.assertNotIn("discount", params)
        self.assertNotIn("final_price", params)
