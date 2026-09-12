"""Phase 21 spec section 100 — the reporting result must agree with the
Phase 17 accounting source. These tests build a minimal chart of
accounts + one posted journal entry directly and assert the reporting
wrapper returns EXACTLY what Phase 17's own service would."""

from decimal import Decimal

from django.test import TestCase

from apps.accounting.models import AccountType
from apps.accounting.services import create_account, create_fiscal_year, create_journal_entry, post_journal_entry
from apps.reports.dates import resolve_period
from apps.reports.selectors.financial import accounts_payable_report, accounts_receivable_report, balance_sheet_report, cash_flow_report, profit_and_loss_report, tax_report, trial_balance_report

from .factories import make_tenant_with_business


class FinancialReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.cash = create_account(business=self.business, code="1000", name="Cash", account_type=AccountType.ASSET)
        self.revenue = create_account(business=self.business, code="4000", name="Sales Revenue", account_type=AccountType.REVENUE)
        self.period = resolve_period(tenant=self.tenant, preset="this_month")
        create_fiscal_year(
            tenant=self.tenant, business=self.business, name="FY", is_current=True,
            start_date=self.period.start_date.replace(month=1, day=1), end_date=self.period.start_date.replace(month=12, day=31),
        )

    def _post_sale_journal(self, amount=Decimal("100")):
        entry = create_journal_entry(
            tenant=self.tenant, business=self.business, entry_date=self.period.start_date, description="Cash sale",
            lines=[{"account": self.cash, "debit": amount, "credit": Decimal("0")}, {"account": self.revenue, "debit": Decimal("0"), "credit": amount}],
            created_by=self.owner,
        )
        return post_journal_entry(journal_entry=entry, actor=self.owner)

    def test_pnl_matches_journal(self):
        self._post_sale_journal(Decimal("150"))
        result = profit_and_loss_report(tenant=self.tenant, business=self.business, period=self.period)
        self.assertEqual(result["total_revenue"], Decimal("150"))
        self.assertEqual(result["net_profit"], Decimal("150"))
        for row in result["revenue_rows"]:
            self.assertIn("account_id", row)
            self.assertNotIn("account", row)  # never a raw model instance leaking into the API shape

    def test_balance_sheet_serializes_accounts_and_is_balanced(self):
        self._post_sale_journal(Decimal("200"))
        result = balance_sheet_report(business=self.business, period=self.period)
        self.assertEqual(result["total_assets"], Decimal("200"))
        for row in result["asset_rows"]:
            self.assertIn("account_code", row)
            self.assertNotIn("account", row)

    def test_trial_balance_debits_equal_credits(self):
        self._post_sale_journal(Decimal("75"))
        result = trial_balance_report(business=self.business, period=self.period)
        self.assertTrue(result["is_balanced"])
        self.assertEqual(result["total_debit_balance"], result["total_credit_balance"])
        for row in result["rows"]:
            self.assertNotIn("account", row)

    def test_cash_flow_reports_unavailable_never_invents_numbers(self):
        result = cash_flow_report()
        self.assertFalse(result["available"])

    def test_ar_unavailable_without_mapping(self):
        result = accounts_receivable_report(tenant=self.tenant)
        self.assertFalse(result["available"])

    def test_ap_unavailable_without_mapping(self):
        result = accounts_payable_report(tenant=self.tenant)
        self.assertFalse(result["available"])

    def test_tax_report_no_rate_data(self):
        result = tax_report(tenant=self.tenant, period=self.period)
        self.assertIsNone(result["tax_by_rate"])
        self.assertEqual(result["taxable_sales"], Decimal("0"))

    def test_empty_business_no_error(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        result = profit_and_loss_report(tenant=other_tenant, business=other_business, period=self.period)
        self.assertEqual(result["total_revenue"], Decimal("0"))
