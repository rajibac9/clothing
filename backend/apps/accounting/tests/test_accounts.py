from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.accounting.models import AccountType, NormalBalance
from apps.accounting.services import activate_account, create_account, deactivate_account, update_account

from .factories import make_account, make_tenant_with_business


class AccountServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_account(self):
        account = make_account(self.business, "1110", "Cash", AccountType.ASSET)
        self.assertTrue(account.is_active)
        self.assertTrue(account.allow_posting)

    def test_normal_balance_derived_from_type(self):
        asset = make_account(self.business, "1000", "Assets", AccountType.ASSET)
        liability = make_account(self.business, "2000", "Liabilities", AccountType.LIABILITY)
        equity = make_account(self.business, "3000", "Equity", AccountType.EQUITY)
        revenue = make_account(self.business, "4000", "Revenue", AccountType.REVENUE)
        expense = make_account(self.business, "5000", "Expense", AccountType.EXPENSE)
        self.assertEqual(asset.normal_balance, NormalBalance.DEBIT)
        self.assertEqual(expense.normal_balance, NormalBalance.DEBIT)
        self.assertEqual(liability.normal_balance, NormalBalance.CREDIT)
        self.assertEqual(equity.normal_balance, NormalBalance.CREDIT)
        self.assertEqual(revenue.normal_balance, NormalBalance.CREDIT)

    def test_client_supplied_normal_balance_ignored(self):
        account = create_account(business=self.business, code="1111", name="Cash 2", account_type=AccountType.ASSET, normal_balance="credit")
        self.assertEqual(account.normal_balance, NormalBalance.DEBIT)

    def test_duplicate_code_within_business_rejected(self):
        make_account(self.business, "1110")
        with self.assertRaises(ApplicationError):
            make_account(self.business, "1110", name="Other")

    def test_same_code_allowed_across_businesses(self):
        other_tenant, _, other_business = make_tenant_with_business()
        make_account(self.business, "1110")
        account = make_account(other_business, "1110")
        self.assertEqual(account.code, "1110")

    def test_hierarchical_account(self):
        parent = make_account(self.business, "1000", "Assets", allow_posting=False)
        child = make_account(self.business, "1110", "Cash", parent=parent)
        self.assertEqual(child.parent_id, parent.id)

    def test_cannot_use_parent_from_another_business(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_parent = make_account(other_business, "1000")
        with self.assertRaises(ApplicationError):
            make_account(self.business, "1110", parent=other_parent)

    def test_cannot_set_self_as_parent(self):
        account = make_account(self.business, "1110")
        with self.assertRaises(ApplicationError):
            update_account(account=account, parent=account)

    def test_cannot_create_circular_hierarchy(self):
        a = make_account(self.business, "1000", "A", allow_posting=False)
        b = make_account(self.business, "1100", "B", parent=a, allow_posting=False)
        c = make_account(self.business, "1110", "C", parent=b)
        with self.assertRaises(ApplicationError):
            update_account(account=a, parent=c)

    def test_deactivate_and_reactivate(self):
        account = make_account(self.business, "1110")
        account = deactivate_account(account=account)
        self.assertFalse(account.is_active)
        account = activate_account(account=account)
        self.assertTrue(account.is_active)

    def test_demoting_posting_account_with_lines_rejected(self):
        from apps.accounting.services import add_journal_line, create_journal_entry

        from .factories import make_fiscal_year

        make_fiscal_year(self.tenant, self.business)
        cash = make_account(self.business, "1110", "Cash")
        revenue = make_account(self.business, "4000", "Revenue", AccountType.REVENUE)
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=cash, debit="100")
        add_journal_line(journal_entry=entry, account=revenue, credit="100")

        with self.assertRaises(ApplicationError):
            update_account(account=cash, allow_posting=False)
