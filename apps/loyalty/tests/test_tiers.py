from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.loyalty.services import calculate_tier, create_loyalty_tier, delete_loyalty_tier, update_loyalty_tier

from .factories import make_loyalty_account, make_loyalty_program, make_loyalty_tier, make_tenant_with_business


class LoyaltyTierTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business)

    def test_create_tier(self):
        tier = make_loyalty_tier(self.program, name="Gold", code="GOLD", minimum_lifetime_points=5000)
        self.assertEqual(tier.minimum_lifetime_points, 5000)

    def test_duplicate_code_per_program_rejected(self):
        make_loyalty_tier(self.program, code="DUP")
        with self.assertRaises(Exception):
            make_loyalty_tier(self.program, code="dup", name="Other")

    def test_same_code_allowed_in_different_program(self):
        other_program = make_loyalty_program(self.tenant, self.business, name="Other", code="OTHERPROG")
        make_loyalty_tier(self.program, code="SHARED")
        make_loyalty_tier(other_program, code="SHARED")  # no exception

    def test_calculate_tier_picks_highest_qualifying(self):
        make_loyalty_tier(self.program, name="Bronze", code="BRONZE", minimum_lifetime_points=0)
        silver = make_loyalty_tier(self.program, name="Silver", code="SILVER2", minimum_lifetime_points=1000)
        gold = make_loyalty_tier(self.program, name="Gold", code="GOLD2", minimum_lifetime_points=5000)

        self.assertEqual(calculate_tier(program=self.program, lifetime_points=500).code, "BRONZE")
        self.assertEqual(calculate_tier(program=self.program, lifetime_points=1000).pk, silver.pk)
        self.assertEqual(calculate_tier(program=self.program, lifetime_points=4999).pk, silver.pk)
        self.assertEqual(calculate_tier(program=self.program, lifetime_points=5000).pk, gold.pk)
        self.assertEqual(calculate_tier(program=self.program, lifetime_points=99999).pk, gold.pk)

    def test_calculate_tier_none_below_lowest_threshold(self):
        make_loyalty_tier(self.program, name="Silver", code="SILVER3", minimum_lifetime_points=1000)
        self.assertIsNone(calculate_tier(program=self.program, lifetime_points=0))

    def test_inactive_tier_not_considered(self):
        make_loyalty_tier(self.program, name="Bronze", code="BRONZE2", minimum_lifetime_points=0)
        gold = make_loyalty_tier(self.program, name="Gold", code="GOLD3", minimum_lifetime_points=5000, is_active=False)
        self.assertNotEqual(getattr(calculate_tier(program=self.program, lifetime_points=99999), "pk", None), gold.pk)

    def test_delete_blocked_once_held_by_account(self):
        from .factories import make_customer

        tier = make_loyalty_tier(self.program, name="Bronze", code="BRONZE3", minimum_lifetime_points=0)
        customer = make_customer(self.tenant)
        account = make_loyalty_account(self.tenant, self.business, customer, self.program)
        account.current_tier = tier
        account.save(update_fields=["current_tier"])
        with self.assertRaises(ApplicationError):
            delete_loyalty_tier(tier=tier)

    def test_negative_multiplier_rejected(self):
        with self.assertRaises(Exception):
            create_loyalty_tier(program=self.program, name="Bad", code="BAD", points_multiplier=Decimal("-1"))
