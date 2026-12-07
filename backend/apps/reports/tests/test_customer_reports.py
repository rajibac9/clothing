from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.customers import customer_dashboard, customer_lifetime_value, customer_sales_report, customer_segments, top_customers

from .factories import make_confirmed_sale, make_customer, make_stocked_product, make_tenant_with_business


class CustomerReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.customer = make_customer(self.tenant)
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_customer_dashboard_counts(self):
        result = customer_dashboard(tenant=self.tenant, period=self.period)
        self.assertEqual(result["total_customers"], 1)
        self.assertEqual(result["new_customers"], 1)
        self.assertEqual(result["active_customers"], 0)

    def test_active_customer_after_sale(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), customer=self.customer, actor=self.owner)
        result = customer_dashboard(tenant=self.tenant, period=self.period)
        self.assertEqual(result["active_customers"], 1)

    def test_customer_sales_report_matches_source(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("2"), customer=self.customer, actor=self.owner)
        rows = customer_sales_report(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["total_spend"], Decimal("200.0000"))
        self.assertEqual(rows[0]["net_spend"], Decimal("200.0000"))

    def test_top_customers_empty_when_no_sales(self):
        self.assertEqual(top_customers(tenant=self.tenant, period=self.period), [])

    def test_segments_zero_division_safe(self):
        result = customer_segments(tenant=self.tenant, period=self.period)
        self.assertEqual(result["high_value"], 0)

    def test_lifetime_value_no_orders(self):
        result = customer_lifetime_value(tenant=self.tenant, customer=self.customer)
        self.assertEqual(result["net_spend_to_date"], Decimal("0"))
        self.assertTrue(result["is_estimate"])

    def test_tenant_isolation(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        make_customer(other_tenant)
        result = customer_dashboard(tenant=self.tenant, period=self.period)
        self.assertEqual(result["total_customers"], 1)  # never counts the other tenant's customer
