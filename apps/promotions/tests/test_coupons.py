from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.promotions.services import activate_coupon, create_coupon, deactivate_coupon, delete_coupon, update_coupon

from .factories import make_coupon, make_promotion, make_tenant_with_business


class CouponCodeTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.promo = make_promotion(self.tenant, self.business)

    def test_create_coupon(self):
        coupon = make_coupon(self.promo, code="welcome10")
        self.assertEqual(coupon.code, "WELCOME10")
        self.assertEqual(coupon.business_id, self.business.id)

    def test_coupon_unique_per_business_case_insensitive_across_promotions(self):
        make_coupon(self.promo, code="SAVE10")
        other_promo = make_promotion(self.tenant, self.business, name="Other")
        with self.assertRaises(Exception):
            create_coupon(promotion=other_promo, code="save10")

    def test_same_code_allowed_in_different_business(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, business2 = make_tenant_with_owner_and_business()
        promo2 = make_promotion(_t2, business2, name="Other Tenant Promo")
        make_coupon(self.promo, code="SHARED10")
        # No exception — different business.
        make_coupon(promo2, code="SHARED10")

    def test_expires_before_starts_rejected(self):
        import datetime

        from django.utils import timezone

        with self.assertRaises(Exception):
            create_coupon(
                promotion=self.promo, code="BADRANGE",
                starts_at=timezone.now(), expires_at=timezone.now() - datetime.timedelta(days=1),
            )

    def test_activate_and_deactivate(self):
        coupon = make_coupon(self.promo)
        deactivate_coupon(coupon=coupon)
        coupon.refresh_from_db()
        self.assertFalse(coupon.is_active)
        activate_coupon(coupon=coupon)
        coupon.refresh_from_db()
        self.assertTrue(coupon.is_active)

    def test_update_coupon(self):
        coupon = make_coupon(self.promo)
        update_coupon(coupon=coupon, usage_limit=50)
        coupon.refresh_from_db()
        self.assertEqual(coupon.usage_limit, 50)

    def test_cross_business_coupon_rejected(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, other_business = make_tenant_with_owner_and_business()
        from apps.promotions.models import CouponCode

        with self.assertRaises(Exception):
            coupon = CouponCode(business=other_business, promotion=self.promo, code="MISMATCH")
            coupon.full_clean()
