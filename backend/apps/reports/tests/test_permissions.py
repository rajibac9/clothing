"""Phase 21 spec section 66-69 — RBAC, including the explicit "Cashiers
should NOT automatically see profit/full accounting" requirement."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.engine import has_permission
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class ReportsRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_cashier_sees_dashboard_but_not_financial(self):
        cashier = make_user("cashier_rep1")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)

        dashboard = self.client.get("/api/v1/reports/dashboard/", **self._headers())
        self.assertEqual(dashboard.status_code, status.HTTP_200_OK)
        self.assertNotIn("profit", dashboard.data["data"]["monthly"])  # no reports.advanced.view -> no profit slice
        self.assertNotIn("receivables_payables", dashboard.data["data"])

        financial = self.client.get("/api/v1/reports/financial/profit-loss/", **self._headers())
        self.assertEqual(financial.status_code, status.HTTP_403_FORBIDDEN)

        sales = self.client.get("/api/v1/reports/sales/", **self._headers())
        self.assertEqual(sales.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_owner_sees_advanced_dashboard(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/reports/dashboard/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("profit", response.data["data"]["monthly"])
        self.assertIn("receivables_payables", response.data["data"])

    def test_inventory_manager_has_inventory_but_not_financial(self):
        manager = make_user("inv_manager1")
        add_member(self.tenant, manager, role_codes=["INVENTORY_MANAGER"])
        self.assertTrue(has_permission(manager, self.tenant, "reports.inventory.view"))
        self.assertFalse(has_permission(manager, self.tenant, "reports.financial.view"))

    def test_accountant_has_financial_and_advanced(self):
        accountant = make_user("accountant_rep1")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        self.assertTrue(has_permission(accountant, self.tenant, "reports.financial.view"))
        self.assertTrue(has_permission(accountant, self.tenant, "reports.advanced.view"))

    def test_export_requires_separate_permission_from_view(self):
        sales_manager = make_user("sales_manager_rep1")
        add_member(self.tenant, sales_manager, role_codes=["SALES_MANAGER"])
        self.client.force_authenticate(user=sales_manager)

        # SALES_MANAGER has reports.sales.view AND .export (existing Phase 04-era grant).
        response = self.client.get("/api/v1/reports/sales/products/?export=csv", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.get("Content-Type"), "text/csv")

    def test_unauthenticated_rejected(self):
        response = self.client.get("/api/v1/reports/dashboard/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
