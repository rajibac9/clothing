"""Time-based checks — spec sections 26, 65, 22-23."""

from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.accounting.tests.factories import make_full_accounting_setup
from apps.accounting.tests.factories import make_tenant_with_business as make_accounting_tenant
from apps.notifications.choices import NotificationType
from apps.notifications.models import Notification
from apps.notifications.periodic_checks import check_accounting_integrity, check_coupons_near_limit, check_promotions_ending_soon
from apps.promotions.services import activate_promotion
from apps.promotions.tests.factories import make_coupon, make_promotion, make_tenant_with_business
from apps.roles.tests.factories import add_member, make_user


class PromotionEndingSoonTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.manager = make_user("promo_periodic_mgr")
        add_member(self.tenant, self.manager, role_codes=["SALES_MANAGER"])

    def test_promotion_ending_within_the_window_notifies(self):
        # self.owner (STORE_OWNER) also holds promotions.promotion.update.
        promotion = make_promotion(self.tenant, self.business, end_at=timezone.now() + timedelta(hours=12))
        activate_promotion(promotion=promotion, actor=self.owner)
        created = check_promotions_ending_soon(self.tenant)
        self.assertEqual(len(created), 2)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.PROMOTION_ENDING_SOON).exists())

    def test_promotion_far_from_ending_does_not_notify(self):
        promotion = make_promotion(self.tenant, self.business, end_at=timezone.now() + timedelta(days=30))
        activate_promotion(promotion=promotion, actor=self.owner)
        created = check_promotions_ending_soon(self.tenant)
        self.assertEqual(len(created), 0)

    def test_open_ended_promotion_never_notifies(self):
        promotion = make_promotion(self.tenant, self.business, end_at=None)
        activate_promotion(promotion=promotion, actor=self.owner)
        created = check_promotions_ending_soon(self.tenant)
        self.assertEqual(len(created), 0)

    def test_sweeping_twice_in_one_day_does_not_duplicate(self):
        promotion = make_promotion(self.tenant, self.business, end_at=timezone.now() + timedelta(hours=12))
        activate_promotion(promotion=promotion, actor=self.owner)
        check_promotions_ending_soon(self.tenant)
        second = check_promotions_ending_soon(self.tenant)
        self.assertEqual(len(second), 0)
        self.assertEqual(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.PROMOTION_ENDING_SOON).count(), 1
        )


class CouponNearLimitTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.manager = make_user("coupon_periodic_mgr")
        add_member(self.tenant, self.manager, role_codes=["SALES_MANAGER"])
        self.promotion = make_promotion(self.tenant, self.business)
        activate_promotion(promotion=self.promotion, actor=self.owner)

    def test_coupon_over_threshold_notifies(self):
        # self.owner (STORE_OWNER) also holds promotions.coupon.update.
        coupon = make_coupon(self.promotion, code="NEARLIMIT", usage_limit=10)
        coupon.usage_count = 9
        coupon.save(update_fields=["usage_count"])
        created = check_coupons_near_limit(self.tenant)
        self.assertEqual(len(created), 2)

    def test_coupon_under_threshold_does_not_notify(self):
        coupon = make_coupon(self.promotion, code="UNDERLIMIT", usage_limit=10)
        coupon.usage_count = 2
        coupon.save(update_fields=["usage_count"])
        created = check_coupons_near_limit(self.tenant)
        self.assertEqual(len(created), 0)

    def test_unlimited_coupon_never_notifies(self):
        make_coupon(self.promotion, code="UNLIMITED", usage_limit=None)
        created = check_coupons_near_limit(self.tenant)
        self.assertEqual(len(created), 0)


class AccountingIntegrityTests(TestCase):
    """
    Genuinely FORCING `Assets != Liabilities + Equity` would mean
    bypassing Phase 17's own double-entry enforcement
    (`post_journal_entry` refuses an unbalanced entry) — this test
    suite verifies THIS wrapper's own behavior (skip vs. check), not
    that double-entry bookkeeping itself can be broken; that guarantee
    is already Phase 17's own test suite's job.
    """

    def test_balanced_books_with_zero_postings_never_notify(self):
        tenant, owner, business, fiscal_year, accounts = make_full_accounting_setup()
        accountant = make_user("accounting_periodic_acct")
        add_member(tenant, accountant, role_codes=["ACCOUNTANT"])

        created = check_accounting_integrity(tenant)
        self.assertEqual(created, [])
        self.assertFalse(Notification.objects.filter(notification_type=NotificationType.ACCOUNTING_INTEGRITY_ALERT).exists())

    def test_no_current_fiscal_year_is_skipped_not_flagged(self):
        tenant, owner, business = make_accounting_tenant()
        created = check_accounting_integrity(tenant)
        self.assertEqual(created, [])
