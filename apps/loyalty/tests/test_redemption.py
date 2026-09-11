from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.loyalty.models import LoyaltyPointTransaction, PointTransactionType
from apps.loyalty.services import adjust_points, calculate_redemption_value, redeem_points, validate_redemption
from apps.loyalty.services.ledger import lock_account

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class RedemptionTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business, redemption_value_per_point=Decimal("0.01"))
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        adjust_points(account=self.account, points=1000, reason="seed balance", actor=self.owner)
        self.account.refresh_from_db()

    def test_redeem_reduces_balance(self):
        redeem_points(account=self.account, program=self.program, points=500, actor=self.owner)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 500)
        self.assertEqual(self.account.lifetime_points_redeemed, 500)

    def test_calculate_redemption_value(self):
        self.assertEqual(calculate_redemption_value(program=self.program, points=100), Decimal("1.0000"))

    def test_insufficient_points_rejected(self):
        with self.assertRaises(ApplicationError):
            redeem_points(account=self.account, program=self.program, points=2000, actor=self.owner)

    def test_minimum_redemption_enforced(self):
        from apps.loyalty.services import update_loyalty_program

        update_loyalty_program(program=self.program, minimum_points_to_redeem=100)
        with self.assertRaises(ApplicationError):
            redeem_points(account=self.account, program=self.program, points=50, actor=self.owner)
        redeem_points(account=self.account, program=self.program, points=100, actor=self.owner)  # no exception

    def test_maximum_redemption_percent_enforced(self):
        from apps.loyalty.services import update_loyalty_program

        update_loyalty_program(program=self.program, maximum_redemption_percent=Decimal("20"))
        # order qualifying spend = $50 -> max redemption value = $10 -> max points = 1000 (at 0.01/point)
        with self.assertRaises(ApplicationError):
            validate_redemption(account=self.account, program=self.program, points=1001, order_qualifying_spend=Decimal("50"))
        validate_redemption(account=self.account, program=self.program, points=1000, order_qualifying_spend=Decimal("50"))  # no exception

    def test_inactive_account_cannot_redeem(self):
        from apps.loyalty.services import suspend_loyalty_account

        suspend_loyalty_account(account=self.account, actor=self.owner)
        with self.assertRaises(ApplicationError):
            redeem_points(account=self.account, program=self.program, points=100, actor=self.owner)

    def test_redemption_ledger_transaction_recorded(self):
        txn, value = redeem_points(account=self.account, program=self.program, points=300, actor=self.owner)
        self.assertEqual(txn.transaction_type, PointTransactionType.REDEEM)
        self.assertEqual(txn.points, -300)
        self.assertEqual(value, Decimal("3.0000"))

    def test_zero_points_rejected(self):
        with self.assertRaises(ApplicationError):
            redeem_points(account=self.account, program=self.program, points=0, actor=self.owner)


class ManualAdjustmentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business)
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def test_bonus_points(self):
        adjust_points(account=self.account, points=500, reason="Birthday reward", actor=self.owner, is_bonus=True)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 500)
        self.assertEqual(self.account.lifetime_points_earned, 500)
        txn = LoyaltyPointTransaction.objects.get(loyalty_account=self.account)
        self.assertEqual(txn.transaction_type, PointTransactionType.BONUS)

    def test_negative_adjustment(self):
        adjust_points(account=self.account, points=500, reason="seed", actor=self.owner)
        adjust_points(account=self.account, points=-100, reason="correction", actor=self.owner)
        self.account.refresh_from_db()
        self.assertEqual(self.account.points_balance, 400)

    def test_reason_required(self):
        with self.assertRaises(ApplicationError):
            adjust_points(account=self.account, points=100, reason="", actor=self.owner)

    def test_actor_required(self):
        with self.assertRaises(ApplicationError):
            adjust_points(account=self.account, points=100, reason="test", actor=None)

    def test_zero_points_rejected(self):
        with self.assertRaises(ApplicationError):
            adjust_points(account=self.account, points=0, reason="test", actor=self.owner)

    def test_cannot_go_negative(self):
        with self.assertRaises(ApplicationError):
            adjust_points(account=self.account, points=-50, reason="test", actor=self.owner)


class LedgerImmutabilityTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business)
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def test_transaction_cannot_be_edited(self):
        txn = adjust_points(account=self.account, points=100, reason="seed", actor=self.owner)
        txn.points = 999
        with self.assertRaises(Exception):
            txn.save()

    def test_transaction_cannot_be_deleted(self):
        txn = adjust_points(account=self.account, points=100, reason="seed", actor=self.owner)
        with self.assertRaises(Exception):
            txn.delete()

    def test_reconcile_balance_matches_ledger(self):
        from apps.loyalty.services import reconcile_loyalty_balance

        adjust_points(account=self.account, points=100, reason="a", actor=self.owner)
        adjust_points(account=self.account, points=-30, reason="b", actor=self.owner)
        self.account.refresh_from_db()
        result = reconcile_loyalty_balance(account=self.account)
        self.assertTrue(result["matches"])
        self.assertEqual(result["ledger_balance"], 70)
