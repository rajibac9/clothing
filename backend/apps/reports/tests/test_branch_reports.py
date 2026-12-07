from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.branches import branch_comparison, branch_performance

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business


class BranchReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.branches.tests.factories import make_branch
        from apps.warehouses.tests.factories import make_warehouse

        self.branch_a = make_branch(self.business, name="Branch A", code="BRA")
        self.branch_b = make_branch(self.business, name="Branch B", code="BRB")
        self.warehouse_a = make_warehouse(self.business, branch=self.branch_a)
        self.warehouse_b = make_warehouse(self.business, branch=self.branch_b)
        self.product = make_stocked_product(self.tenant, self.warehouse_a, selling_price=Decimal("100"))
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_branch_performance_isolates_each_branch(self):
        make_confirmed_sale(self.tenant, self.warehouse_a, self.product, quantity=Decimal("1"), actor=self.owner, branch=self.branch_a)
        rows = {r["branch_id"]: r for r in branch_performance(tenant=self.tenant, period=self.period)}
        self.assertEqual(rows[self.branch_a.public_id]["sales"], Decimal("100.0000"))
        self.assertEqual(rows[self.branch_b.public_id]["sales"], Decimal("0"))

    def test_branch_comparison(self):
        make_confirmed_sale(self.tenant, self.warehouse_a, self.product, quantity=Decimal("1"), actor=self.owner, branch=self.branch_a)
        result = branch_comparison(tenant=self.tenant, period=self.period, branch_a=self.branch_a, branch_b=self.branch_b)
        self.assertEqual(result["branch_a"]["sales"], Decimal("100.0000"))
        self.assertEqual(result["branch_b"]["sales"], Decimal("0"))
