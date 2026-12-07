from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.employees import employee_sales_report

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business


class EmployeeSalesReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_no_linked_employee_returns_empty(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner)
        self.assertEqual(employee_sales_report(tenant=self.tenant, period=self.period), [])

    def test_linked_employee_shows_their_sales_never_payroll(self):
        from apps.employees.services import create_employee, link_employee_user

        employee = create_employee(tenant=self.tenant, business=self.business, first_name="Jane", last_name="Doe", hire_date="2026-01-01")
        link_employee_user(employee=employee, user=self.owner, tenant=self.tenant)

        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("2"), actor=self.owner)
        rows = employee_sales_report(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["employee_id"], employee.public_id)
        self.assertEqual(rows[0]["sales"], Decimal("200.0000"))
        self.assertNotIn("salary", rows[0])
        self.assertNotIn("compensation", rows[0])
