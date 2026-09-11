import datetime

from django.test import TestCase
from django.utils import timezone

from apps.loyalty.models import LoyaltyPointTransaction, PointTransactionType
from apps.loyalty.services import adjust_points, expire_points, redeem_points
from apps.loyalty.services.ledger import _post_transaction, lock_account

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class ExpirationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business, points_expiry_enabled=True, points_expiry_days=365)
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def _earn_with_expiry(self, points, expires_at):
        locked = lock_account(self.account)
        return _post_transaction(
            account=locked, transaction_type=PointTransactionType.EARN, points=points,
            reference_type="sales_order", reference_id=f"fake-{points}-{expires_at.isoformat()}",
            source_amount=points, expires_at=expires_at,
        )

    def test_expired_points_are_removed(self):
        self._earn_with_expiry(100, timezone.now() - datetime.timedelta(days=1))
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)

        posted = expire_points(account=self.account)
        self.assertEqual(len(posted), 1)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)

    def test_non_expired_points_untouched(self):
        self._earn_with_expiry(100, timezone.now() + datetime.timedelta(days=30))
        posted = expire_points(account=self.account)
        self.assertEqual(posted, [])
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 100)

    def test_partially_redeemed_points_expire_only_remainder(self):
        self._earn_with_expiry(100, timezone.now() - datetime.timedelta(days=1))
        self.account.refresh_from_db()
        redeem_points(account=self.account, program=self.program, points=60, actor=self.owner)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 40)

        expire_points(account=self.account)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)  # only the remaining 40 expired, never negative

    def test_expiration_is_idempotent_per_lot(self):
        self._earn_with_expiry(50, timezone.now() - datetime.timedelta(days=1))
        expire_points(account=self.account)
        posted_again = expire_points(account=self.account)
        self.assertEqual(posted_again, [])
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)

    def test_oldest_lot_consumed_first_by_redemption(self):
        old_lot = self._earn_with_expiry(50, timezone.now() + datetime.timedelta(days=1))
        self.account.refresh_from_db()
        new_lot = self._earn_with_expiry(50, timezone.now() + datetime.timedelta(days=60))
        self.account.refresh_from_db()

        # Redeem 30 — should come from the OLDER lot (expiring in 1 day) first.
        redeem_points(account=self.account, program=self.program, points=30, actor=self.owner)
        self.account.refresh_from_db()

        from apps.loyalty.services.expiration import _lot_remaining_by_transaction

        remaining = _lot_remaining_by_transaction(self.account)
        self.assertEqual(remaining.get(old_lot.pk, 0), 20)
        self.assertEqual(remaining.get(new_lot.pk, 0), 50)

    def test_never_expires_more_than_available(self):
        self._earn_with_expiry(100, timezone.now() - datetime.timedelta(days=1))
        self.account.refresh_from_db()
        adjust_points(account=self.account, points=-90, reason="correction", actor=self.owner)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 10)

        expire_points(account=self.account)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 0)  # never went negative despite a 100-point lot
