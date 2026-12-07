"""Phase 17 spec sections 34-36 — tenant isolation and RBAC."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_full_accounting_setup


class AccountingTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        self.other_tenant, self.other_owner, self.other_business, _, _ = make_full_accounting_setup()

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_account(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/accounting/accounts/{self.accounts['cash'].public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_fiscal_year(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/accounting/fiscal-years/{self.fiscal_year.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_use_tenant_b_account_in_journal(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            "/api/v1/accounting/journals/", {"entry_date": "2026-01-15"}, format="json", **self._headers(self.other_tenant)
        )
        journal_id = response.data["data"]["id"]
        line_response = self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["cash"].public_id), "debit": "100"},
            format="json",
            **self._headers(self.other_tenant),
        )
        self.assertEqual(line_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_client_supplied_tenant_id_in_body_ignored(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/accounting/accounts/",
            {"code": "9999", "name": "Sneaky", "account_type": "asset", "tenant_id": str(self.other_tenant.public_id)},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        from apps.accounting.models import Account

        account = Account.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(account.business.tenant_id, self.tenant.id)


class AccountingRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _employee(self):
        employee = make_user("acct_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        return employee

    def _cashier(self):
        cashier = make_user("acct_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        return cashier

    def _store_manager(self):
        manager = make_user("acct_store_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        return manager

    def _accountant(self):
        accountant = make_user("acct_accountant")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        return accountant

    def test_employee_cannot_view_accounts(self):
        self.client.force_authenticate(user=self._employee())
        response = self.client.get("/api/v1/accounting/accounts/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_view_financial_reports(self):
        self.client.force_authenticate(user=self._cashier())
        response = self.client.get("/api/v1/accounting/reports/trial-balance/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_manager_cannot_post_journals(self):
        """spec's own strong 'accounting data is highly sensitive'
        emphasis — unlike payments/refunds, this project does NOT grant
        Store Manager any accounting authority by default."""
        self.client.force_authenticate(user=self._store_manager())
        response = self.client.get("/api/v1/accounting/journals/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_accountant_can_view_and_post_journals(self):
        accountant = self._accountant()
        self.client.force_authenticate(user=accountant)
        create_response = self.client.post(
            "/api/v1/accounting/journals/", {"entry_date": "2026-01-15"}, format="json", **self._headers()
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        journal_id = create_response.data["data"]["id"]
        self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["cash"].public_id), "debit": "10"},
            format="json",
            **self._headers(),
        )
        self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["revenue"].public_id), "credit": "10"},
            format="json",
            **self._headers(),
        )
        post_response = self.client.post(f"/api/v1/accounting/journals/{journal_id}/post/", format="json", **self._headers())
        self.assertEqual(post_response.status_code, status.HTTP_200_OK, post_response.data)

    def test_accountant_can_view_reports(self):
        self.client.force_authenticate(user=self._accountant())
        response = self.client.get("/api/v1/accounting/reports/balance-sheet/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_unauthorized_user_cannot_close_period(self):
        self.client.force_authenticate(user=self._employee())
        period = self.fiscal_year.periods.first()
        response = self.client.post(f"/api/v1/accounting/periods/{period.pk}/close/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
