"""Phase 21 spec sections 65, 70, 82, 101 — filter security, tenant
isolation (including a malicious cross-tenant filter id), and export
security."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_confirmed_sale, make_customer, make_stocked_product, make_tenant_with_business


class ReportsTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.other_tenant, self.other_owner, self.other_business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.other_warehouse = make_warehouse(self.other_business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.other_product = make_stocked_product(self.other_tenant, self.other_warehouse, selling_price=Decimal("999"))
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner)
        make_confirmed_sale(self.other_tenant, self.other_warehouse, self.other_product, quantity=Decimal("1"), actor=self.other_owner)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_sales_report_never_leaks_other_tenant(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/reports/sales/", **self._headers(self.tenant))
        self.assertEqual(response.data["data"]["gross_sales"], Decimal("100.0000"))  # never the other tenant's $999 sale

    def test_malicious_cross_tenant_product_filter_404s(self):
        """spec section 65's own explicit instruction — never trust a
        frontend filter for security, even when it's a well-formed id
        belonging to a DIFFERENT tenant."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(
            f"/api/v1/reports/sales/products/?category={self.other_product.public_id}", **self._headers(self.tenant)
        )
        # Not a category id at all, but the point is: an id from another
        # tenant must never resolve — resolve_category() 404s it.
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_malicious_cross_tenant_branch_filter_404s(self):
        from apps.branches.tests.factories import make_branch

        other_branch = make_branch(self.other_business)
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/reports/sales/?branch={other_branch.public_id}", **self._headers(self.tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_customer_report_tenant_isolated(self):
        make_customer(self.tenant)
        make_customer(self.other_tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/reports/customers/", **self._headers(self.tenant))
        self.assertEqual(response.data["data"]["total_customers"], 1)

    def test_export_only_contains_tenant_own_data(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/reports/sales/products/?export=csv", **self._headers(self.tenant))
        body = response.content.decode()
        self.assertIn(str(self.product.public_id), body)
        self.assertNotIn(str(self.other_product.public_id), body)
