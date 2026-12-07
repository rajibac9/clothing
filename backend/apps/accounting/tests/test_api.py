from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_account, make_full_accounting_setup


class AccountingAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_account(self):
        response = self.client.post(
            "/api/v1/accounting/accounts/", {"code": "1999", "name": "Test", "account_type": "asset"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["normal_balance"], "debit")

    def test_list_accounts(self):
        response = self.client.get("/api/v1/accounting/accounts/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(response.data["count"], 12)

    def test_create_fiscal_year_via_api(self):
        response = self.client.post(
            "/api/v1/accounting/fiscal-years/",
            {"name": "FY2027", "start_date": "2027-01-01", "end_date": "2027-12-31"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(len(response.data["data"]["periods"]), 12)

    def test_full_journal_lifecycle_via_api(self):
        create_response = self.client.post(
            "/api/v1/accounting/journals/", {"entry_date": "2026-01-15", "description": "Test entry"}, format="json", **self._headers()
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        journal_id = create_response.data["data"]["id"]

        self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["cash"].public_id), "debit": "100"},
            format="json",
            **self._headers(),
        )
        self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["revenue"].public_id), "credit": "100"},
            format="json",
            **self._headers(),
        )

        post_response = self.client.post(f"/api/v1/accounting/journals/{journal_id}/post/", format="json", **self._headers())
        self.assertEqual(post_response.status_code, status.HTTP_200_OK, post_response.data)
        self.assertEqual(post_response.data["data"]["status"], "posted")

        reverse_response = self.client.post(f"/api/v1/accounting/journals/{journal_id}/reverse/", {}, format="json", **self._headers())
        self.assertEqual(reverse_response.status_code, status.HTTP_201_CREATED, reverse_response.data)

    def test_unbalanced_journal_rejected_via_api(self):
        create_response = self.client.post(
            "/api/v1/accounting/journals/", {"entry_date": "2026-01-15"}, format="json", **self._headers()
        )
        journal_id = create_response.data["data"]["id"]
        self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["cash"].public_id), "debit": "100"},
            format="json",
            **self._headers(),
        )
        self.client.post(
            f"/api/v1/accounting/journals/{journal_id}/lines/",
            {"account_id": str(self.accounts["revenue"].public_id), "credit": "50"},
            format="json",
            **self._headers(),
        )
        response = self.client.post(f"/api/v1/accounting/journals/{journal_id}/post/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_set_mapping_via_api(self):
        response = self.client.post(
            "/api/v1/accounting/mappings/",
            {"mapping_type": "cash", "account_id": str(self.accounts["cash"].public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_trial_balance_report_endpoint(self):
        from apps.accounting.services import add_journal_line, create_journal_entry, post_journal_entry

        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-05")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=Decimal("500"))
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("500"))
        post_journal_entry(journal_entry=entry)

        response = self.client.get("/api/v1/accounting/reports/trial-balance/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(response.data["data"]["is_balanced"])

    def test_general_ledger_requires_account_param(self):
        response = self.client.get("/api/v1/accounting/reports/general-ledger/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_profit_loss_report_endpoint(self):
        response = self.client.get(
            "/api/v1/accounting/reports/profit-loss/?date_from=2026-01-01&date_to=2026-12-31", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_balance_sheet_report_endpoint(self):
        response = self.client.get("/api/v1/accounting/reports/balance-sheet/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(response.data["data"]["is_balanced"])

    def test_close_period_and_fiscal_year_via_api(self):
        for period in self.fiscal_year.periods.all():
            response = self.client.post(f"/api/v1/accounting/periods/{period.pk}/close/", format="json", **self._headers())
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        response = self.client.post(f"/api/v1/accounting/fiscal-years/{self.fiscal_year.public_id}/close/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["status"], "closed")
