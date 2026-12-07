from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.loyalty import loyalty_summary, loyalty_tier_distribution

from .factories import make_confirmed_sale, make_customer, make_stocked_product, make_tenant_with_business


class LoyaltyReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.customer = make_customer(self.tenant)
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def _program_with_account(self):
        from apps.loyalty.services import create_loyalty_program, enroll_customer

        program = create_loyalty_program(tenant=self.tenant, business=self.business, name="Rewards", code="REW1", currency="NPR", points_per_currency_unit=Decimal("1"))
        account = enroll_customer(tenant=self.tenant, business=self.business, customer=self.customer, program=program)
        return program, account

    def test_loyalty_summary_matches_ledger(self):
        self._program_with_account()
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), customer=self.customer, actor=self.owner)
        result = loyalty_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["loyalty_members"], 1)
        self.assertEqual(result["points_earned"], 100)
        self.assertEqual(result["outstanding_points"], 100)

    def test_tier_distribution_no_hardcoded_names(self):
        program, account = self._program_with_account()
        from apps.loyalty.services import create_loyalty_tier

        tier = create_loyalty_tier(program=program, name="Custom Tier Name", code="CUSTOM", minimum_lifetime_points=0)
        account.current_tier = tier
        account.save(update_fields=["current_tier"])
        rows = loyalty_tier_distribution(tenant=self.tenant)
        self.assertEqual(rows[0]["tier_name"], "Custom Tier Name")
        self.assertEqual(rows[0]["customers"], 1)

    def test_no_loyalty_program_returns_zeros(self):
        result = loyalty_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["loyalty_members"], 0)
        self.assertEqual(result["points_earned"], 0)
        self.assertEqual(result["outstanding_points"], 0)
