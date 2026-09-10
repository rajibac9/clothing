from decimal import Decimal

from django.test import TestCase

from apps.accounting.services import add_journal_line, create_journal_entry, post_journal_entry
from apps.accounting.services.reports import balance_sheet, general_ledger, profit_and_loss, trial_balance

from .factories import make_full_accounting_setup


class ReportsTestCase(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()

    def _post(self, entry_date, lines):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date=entry_date)
        for account_key, side, amount in lines:
            kwargs = {side: Decimal(amount)}
            add_journal_line(journal_entry=entry, account=self.accounts[account_key], **kwargs)
        return post_journal_entry(journal_entry=entry)

    def test_general_ledger_running_balance(self):
        self._post("2026-01-05", [("cash", "debit", "500"), ("revenue", "credit", "500")])
        self._post("2026-01-10", [("expense_default", "debit", "200"), ("cash", "credit", "200")])

        data = general_ledger(account=self.accounts["cash"])
        self.assertEqual(data["opening_balance"], Decimal("0"))
        self.assertEqual(data["closing_balance"], Decimal("300"))
        self.assertEqual(len(data["lines"]), 2)
        self.assertEqual(data["lines"][0]["running_balance"], Decimal("500"))
        self.assertEqual(data["lines"][1]["running_balance"], Decimal("300"))

    def test_general_ledger_opening_balance_excludes_before_date_from(self):
        self._post("2026-01-05", [("cash", "debit", "500"), ("revenue", "credit", "500")])
        data = general_ledger(account=self.accounts["cash"], date_from="2026-01-06")
        self.assertEqual(data["opening_balance"], Decimal("500"))
        self.assertEqual(len(data["lines"]), 0)

    def test_trial_balance_is_balanced(self):
        self._post("2026-01-05", [("cash", "debit", "1000"), ("revenue", "credit", "1000")])
        self._post("2026-01-10", [("expense_default", "debit", "300"), ("cash", "credit", "300")])

        data = trial_balance(business=self.business)
        self.assertTrue(data["is_balanced"])
        self.assertEqual(data["total_debit_balance"], data["total_credit_balance"])

    def test_trial_balance_row_values(self):
        self._post("2026-01-05", [("cash", "debit", "1000"), ("revenue", "credit", "1000")])
        data = trial_balance(business=self.business)
        cash_row = next(r for r in data["rows"] if r["account_code"] == "1110")
        self.assertEqual(cash_row["debit_balance"], Decimal("1000"))
        self.assertEqual(cash_row["credit_balance"], Decimal("0"))
        revenue_row = next(r for r in data["rows"] if r["account_code"] == "4000")
        self.assertEqual(revenue_row["credit_balance"], Decimal("1000"))

    def test_trial_balance_excludes_draft_journals(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-05")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=Decimal("1000"))
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("1000"))
        # never posted

        data = trial_balance(business=self.business)
        self.assertEqual(len(data["rows"]), 0)

    def test_profit_and_loss(self):
        self._post("2026-01-05", [("cash", "debit", "1000"), ("revenue", "credit", "1000")])
        self._post("2026-01-06", [("cogs", "debit", "400"), ("inventory", "credit", "400")])
        self._post("2026-01-10", [("expense_default", "debit", "150"), ("cash", "credit", "150")])

        data = profit_and_loss(tenant=self.tenant, business=self.business, date_from="2026-01-01", date_to="2026-01-31")
        self.assertEqual(data["total_revenue"], Decimal("1000"))
        self.assertEqual(data["cogs_amount"], Decimal("400"))
        self.assertEqual(data["gross_profit"], Decimal("600"))
        self.assertEqual(data["total_operating_expenses"], Decimal("150"))
        self.assertEqual(data["net_profit"], Decimal("450"))

    def test_balance_sheet_equation_holds(self):
        # Owner invests 1000 cash as equity (opening balance style entry).
        self._post("2026-01-01", [("cash", "debit", "1000"), ("equity", "credit", "1000")])
        self._post("2026-01-05", [("bank", "debit", "500"), ("revenue", "credit", "500")])
        self._post("2026-01-10", [("expense_default", "debit", "100"), ("cash", "credit", "100")])

        data = balance_sheet(business=self.business, current_fiscal_year=self.fiscal_year)
        self.assertTrue(data["is_balanced"])
        self.assertEqual(data["total_assets"], data["total_liabilities"] + data["total_equity"])

    def test_balance_sheet_includes_current_year_earnings(self):
        self._post("2026-01-05", [("bank", "debit", "500"), ("revenue", "credit", "500")])
        self._post("2026-01-10", [("expense_default", "debit", "100"), ("bank", "credit", "100")])

        data = balance_sheet(business=self.business, current_fiscal_year=self.fiscal_year)
        self.assertEqual(data["current_year_earnings"], Decimal("400"))
        self.assertTrue(data["is_balanced"])
