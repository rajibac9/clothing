"""
Phase 21 spec sections 76-79, 102 — database aggregation, not
Python-side loops, and a bounded query count regardless of how many
sales orders exist (never N+1 per order/line).
"""

from decimal import Decimal

from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection

from apps.reports.dates import resolve_period
from apps.reports.selectors.products import product_sales_report
from apps.reports.selectors.sales import sales_by_branch, sales_summary, sales_trend

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business

ORDER_COUNT = 40


class ReportQueryCountTests(TestCase):
    """Confirms query count stays roughly CONSTANT as order volume
    grows — the signature of real database aggregation rather than a
    per-row Python loop issuing its own query."""

    @classmethod
    def setUpTestData(cls):
        cls.tenant, cls.owner, cls.business = make_tenant_with_business()
        from apps.branches.tests.factories import make_branch
        from apps.warehouses.tests.factories import make_warehouse

        cls.branch = make_branch(cls.business)
        cls.warehouse = make_warehouse(cls.business, branch=cls.branch)
        cls.product = make_stocked_product(cls.tenant, cls.warehouse, quantity=Decimal("100000"), selling_price=Decimal("50"), cost_price=Decimal("20"))
        for _ in range(ORDER_COUNT):
            make_confirmed_sale(cls.tenant, cls.warehouse, cls.product, quantity=Decimal("1"), actor=cls.owner, branch=cls.branch)
        cls.period = resolve_period(tenant=cls.tenant, preset="this_month")

    def test_sales_summary_query_count_bounded(self):
        with CaptureQueriesContext(connection) as ctx:
            result = sales_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["total_orders"], ORDER_COUNT)
        self.assertLess(len(ctx.captured_queries), 15, "sales_summary() should aggregate in a handful of queries, not one per order")

    def test_sales_trend_query_count_bounded(self):
        with CaptureQueriesContext(connection) as ctx:
            sales_trend(tenant=self.tenant, period=self.period, grouping="day")
        self.assertLess(len(ctx.captured_queries), 10)

    def test_sales_by_branch_query_count_bounded(self):
        with CaptureQueriesContext(connection) as ctx:
            sales_by_branch(tenant=self.tenant, period=self.period)
        self.assertLess(len(ctx.captured_queries), 10)

    def test_product_sales_report_query_count_bounded(self):
        with CaptureQueriesContext(connection) as ctx:
            product_sales_report(tenant=self.tenant, period=self.period)
        self.assertLess(len(ctx.captured_queries), 10)
