from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.purchasing import purchase_summary, supplier_performance, supplier_report

from .factories import make_tenant_with_business


class PurchaseReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.suppliers.tests.factories import make_supplier
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.supplier = make_supplier(self.tenant)
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def _submit_po(self, quantity=Decimal("10"), unit_cost=Decimal("5")):
        from apps.purchasing.services import add_purchase_order_line, approve_purchase_order, create_purchase_order, submit_purchase_order

        from .factories import make_product

        product = make_product(self.tenant)
        po = create_purchase_order(tenant=self.tenant, supplier=self.supplier, warehouse=self.warehouse, currency="NPR")
        add_purchase_order_line(purchase_order=po, product=product, quantity=quantity, unit_cost=unit_cost)
        po = submit_purchase_order(purchase_order=po, submitted_by=self.owner)
        po = approve_purchase_order(purchase_order=po, approved_by=self.owner)
        return po

    def test_purchase_summary_matches_source(self):
        self._submit_po(quantity=Decimal("10"), unit_cost=Decimal("5"))
        result = purchase_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["purchase_orders"], 1)
        self.assertEqual(result["purchase_value"], Decimal("50.0000"))

    def test_draft_po_excluded(self):
        from apps.purchasing.services import create_purchase_order

        create_purchase_order(tenant=self.tenant, supplier=self.supplier, warehouse=self.warehouse, currency="NPR")
        result = purchase_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["purchase_orders"], 0)

    def test_supplier_report(self):
        self._submit_po()
        rows = supplier_report(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["supplier_id"], self.supplier.public_id)

    def test_supplier_performance_no_delivery_dates_returns_none(self):
        self._submit_po()
        result = supplier_performance(tenant=self.tenant, period=self.period)
        self.assertIsNone(result["average_delivery_delay_days"])

    def test_empty_data(self):
        result = purchase_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["purchase_orders"], 0)
        self.assertEqual(result["purchase_value"], Decimal("0"))
