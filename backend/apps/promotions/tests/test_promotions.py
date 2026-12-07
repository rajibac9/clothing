import datetime
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.promotions.models import PromotionStatus
from apps.promotions.services import activate_promotion, add_product_target, archive_promotion, create_promotion, pause_promotion, update_promotion

from .factories import make_product, make_promotion, make_tenant_with_business


def _now_plus(days):
    return timezone.now() + datetime.timedelta(days=days)


class PromotionCRUDTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_percentage_promotion(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("15"))
        self.assertEqual(promo.percentage, Decimal("15"))
        self.assertIsNone(promo.fixed_amount)
        self.assertEqual(promo.status, PromotionStatus.DRAFT)

    def test_create_fixed_promotion(self):
        promo = make_promotion(self.tenant, self.business, promotion_type="fixed_amount_discount", fixed_amount=Decimal("25"))
        self.assertEqual(promo.fixed_amount, Decimal("25"))
        self.assertIsNone(promo.percentage)

    def test_percentage_out_of_range_rejected(self):
        with self.assertRaises(Exception):
            make_promotion(self.tenant, self.business, percentage=Decimal("0"))
        with self.assertRaises(Exception):
            make_promotion(self.tenant, self.business, percentage=Decimal("150"))

    def test_negative_percentage_rejected(self):
        with self.assertRaises(Exception):
            make_promotion(self.tenant, self.business, percentage=Decimal("-5"))

    def test_free_shipping_and_bogo_rejected_at_creation(self):
        """Spec section 7's own 'these must work reliably' scoping — the
        two enum values exist (defined) but create_promotion() refuses
        both (unreachable), see Promotion.clean()/PromotionType docstring."""
        with self.assertRaises(ApplicationError):
            create_promotion(tenant=self.tenant, business=self.business, name="Free Ship", promotion_type="free_shipping", currency="NPR", start_at=timezone.now())
        with self.assertRaises(ApplicationError):
            create_promotion(tenant=self.tenant, business=self.business, name="BOGO", promotion_type="buy_x_get_y", currency="NPR", start_at=timezone.now())

    def test_promotion_code_unique_per_business_case_insensitive(self):
        make_promotion(self.tenant, self.business, code="SUMMER2026")
        with self.assertRaises(Exception):
            make_promotion(self.tenant, self.business, code="summer2026")

    def test_fixed_amount_rejects_maximum_discount(self):
        with self.assertRaises(Exception):
            make_promotion(self.tenant, self.business, promotion_type="fixed_amount_discount", fixed_amount=Decimal("10"), maximum_discount_amount=Decimal("5"))

    def test_end_at_must_be_after_start_at(self):
        promo = make_promotion(self.tenant, self.business)
        with self.assertRaises(Exception):
            update_promotion(promotion=promo, end_at=promo.start_at - datetime.timedelta(days=1))

    def test_wrong_business_rejected(self):
        """A business belonging to a DIFFERENT tenant must never be
        accepted, even though the caller-supplied `tenant` is correct
        (Development Rule 12 — never trust a client-supplied id)."""
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _other_tenant, _other_owner, other_business = make_tenant_with_owner_and_business()
        with self.assertRaises(ApplicationError):
            create_promotion(
                tenant=self.tenant, business=other_business, name="X", promotion_type="percentage_discount",
                percentage=Decimal("5"), currency="NPR", start_at=timezone.now(),
            )


class PromotionLifecycleTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.promo = make_promotion(self.tenant, self.business)

    def test_activate_all_products_needs_no_targets(self):
        activate_promotion(promotion=self.promo, actor=self.owner)
        self.promo.refresh_from_db()
        self.assertEqual(self.promo.status, PromotionStatus.ACTIVE)

    def test_activate_specific_products_requires_a_target(self):
        promo = make_promotion(self.tenant, self.business, target_scope="specific_products")
        with self.assertRaises(ApplicationError):
            activate_promotion(promotion=promo, actor=self.owner)
        product = make_product(self.tenant)
        add_product_target(promotion=promo, product=product)
        activate_promotion(promotion=promo, actor=self.owner)
        promo.refresh_from_db()
        self.assertEqual(promo.status, PromotionStatus.ACTIVE)

    def test_pause_and_reactivate(self):
        activate_promotion(promotion=self.promo, actor=self.owner)
        pause_promotion(promotion=self.promo, actor=self.owner)
        self.promo.refresh_from_db()
        self.assertEqual(self.promo.status, PromotionStatus.PAUSED)
        activate_promotion(promotion=self.promo, actor=self.owner)
        self.promo.refresh_from_db()
        self.assertEqual(self.promo.status, PromotionStatus.ACTIVE)

    def test_archive_is_terminal(self):
        archive_promotion(promotion=self.promo, actor=self.owner)
        self.promo.refresh_from_db()
        self.assertEqual(self.promo.status, PromotionStatus.ARCHIVED)
        with self.assertRaises(ApplicationError):
            activate_promotion(promotion=self.promo, actor=self.owner)
        with self.assertRaises(ApplicationError):
            update_promotion(promotion=self.promo, name="Renamed")

    def test_cannot_activate_already_ended_promotion(self):
        promo = make_promotion(self.tenant, self.business, start_at=_now_plus(-10), end_at=_now_plus(-1))
        with self.assertRaises(ApplicationError):
            activate_promotion(promotion=promo, actor=self.owner)

    def test_restricted_fields_frozen_after_activation(self):
        activate_promotion(promotion=self.promo, actor=self.owner)
        with self.assertRaises(ApplicationError):
            update_promotion(promotion=self.promo, percentage=Decimal("50"))
        update_promotion(promotion=self.promo, name="Renamed Promo")
        self.promo.refresh_from_db()
        self.assertEqual(self.promo.name, "Renamed Promo")

    def test_computed_status_scheduled(self):
        future_promo = make_promotion(self.tenant, self.business, start_at=_now_plus(5))
        activate_promotion(promotion=future_promo, actor=self.owner)
        future_promo.refresh_from_db()
        self.assertEqual(future_promo.computed_status, PromotionStatus.SCHEDULED)
        self.assertFalse(future_promo.is_currently_available)

    def test_computed_status_expired_without_reactivation(self):
        """A promotion that was ACTIVE and simply ran past its own end_at
        stays stored as ACTIVE (no cron flips it) but reports EXPIRED —
        see Promotion.computed_status's own docstring."""
        promo = make_promotion(self.tenant, self.business, start_at=_now_plus(-10), end_at=_now_plus(5))
        activate_promotion(promotion=promo, actor=self.owner)
        promo.end_at = _now_plus(-1)
        promo.save(update_fields=["end_at"])
        self.assertEqual(promo.computed_status, PromotionStatus.EXPIRED)
        self.assertFalse(promo.is_currently_available)
