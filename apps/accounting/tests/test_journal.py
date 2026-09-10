from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.accounting.models import JournalEntryStatus
from apps.accounting.services import (
    add_journal_line,
    close_period,
    create_journal_entry,
    post_journal_entry,
    remove_journal_line,
    reverse_journal_entry,
)

from .factories import make_full_accounting_setup


class JournalEntryCreationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()

    def test_journal_number_format(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        self.assertRegex(entry.journal_number, r"^JE-\d{4}-\d{6}$")

    def test_defaults_to_draft(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        self.assertEqual(entry.status, JournalEntryStatus.DRAFT)

    def test_period_auto_resolved_from_entry_date(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-03-15")
        self.assertEqual(entry.accounting_period.period_number, 3)

    def test_no_period_covering_date_rejected(self):
        with self.assertRaises(ApplicationError):
            create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2030-01-01")

    def test_cross_tenant_business_rejected(self):
        other_tenant, _, _, _, _ = make_full_accounting_setup()
        with self.assertRaises(ApplicationError):
            create_journal_entry(tenant=other_tenant, business=self.business, entry_date="2026-01-15")

    def test_idempotency_via_source_id(self):
        e1 = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15", source_type="expense", source_id="EXP-1")
        e2 = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15", source_type="expense", source_id="EXP-1")
        self.assertEqual(e1.pk, e2.pk)


class JournalLineValidationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        self.entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")

    def test_add_valid_debit_line(self):
        line = add_journal_line(journal_entry=self.entry, account=self.accounts["cash"], debit=Decimal("100"))
        self.assertEqual(line.debit, Decimal("100"))
        self.assertEqual(line.credit, Decimal("0"))

    def test_line_with_both_debit_and_credit_rejected(self):
        with self.assertRaises(ApplicationError):
            add_journal_line(journal_entry=self.entry, account=self.accounts["cash"], debit=Decimal("100"), credit=Decimal("50"))

    def test_line_with_neither_debit_nor_credit_rejected(self):
        with self.assertRaises(ApplicationError):
            add_journal_line(journal_entry=self.entry, account=self.accounts["cash"])

    def test_line_against_inactive_account_rejected(self):
        from apps.accounting.services import deactivate_account

        deactivate_account(account=self.accounts["cash"])
        with self.assertRaises(ApplicationError):
            add_journal_line(journal_entry=self.entry, account=self.accounts["cash"], debit=Decimal("100"))

    def test_line_against_header_account_rejected(self):
        with self.assertRaises(ApplicationError):
            add_journal_line(journal_entry=self.entry, account=self.accounts["assets"], debit=Decimal("100"))

    def test_line_against_account_from_another_business_rejected(self):
        other_tenant, _, other_business, _, other_accounts = make_full_accounting_setup()
        with self.assertRaises(ApplicationError):
            add_journal_line(journal_entry=self.entry, account=other_accounts["cash"], debit=Decimal("100"))

    def test_remove_line_while_draft(self):
        line = add_journal_line(journal_entry=self.entry, account=self.accounts["cash"], debit=Decimal("100"))
        remove_journal_line(line=line)
        self.assertEqual(self.entry.lines.count(), 0)


class JournalPostingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()

    def _balanced_entry(self, amount=Decimal("100")):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=amount)
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=amount)
        return entry

    def test_post_balanced_entry(self):
        entry = self._balanced_entry()
        entry = post_journal_entry(journal_entry=entry, actor=self.owner)
        self.assertEqual(entry.status, JournalEntryStatus.POSTED)
        self.assertIsNotNone(entry.posted_at)

    def test_cannot_post_unbalanced_entry(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=Decimal("100"))
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("90"))
        with self.assertRaises(ApplicationError):
            post_journal_entry(journal_entry=entry)

    def test_cannot_post_entry_with_fewer_than_two_lines(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=Decimal("100"))
        with self.assertRaises(ApplicationError):
            post_journal_entry(journal_entry=entry)

    def test_cannot_post_into_closed_period(self):
        entry = self._balanced_entry()
        period = entry.accounting_period
        close_period(period=period)
        with self.assertRaises(ApplicationError):
            post_journal_entry(journal_entry=entry)

    def test_cannot_double_post(self):
        entry = self._balanced_entry()
        post_journal_entry(journal_entry=entry)
        with self.assertRaises(ApplicationError):
            post_journal_entry(journal_entry=entry)

    def test_posted_journal_lines_are_immutable(self):
        entry = self._balanced_entry()
        entry = post_journal_entry(journal_entry=entry)
        line = entry.lines.first()
        line.debit = Decimal("999")
        with self.assertRaises(ApplicationError):
            line.save()

    def test_posted_journal_line_cannot_be_deleted(self):
        entry = self._balanced_entry()
        entry = post_journal_entry(journal_entry=entry)
        line = entry.lines.first()
        with self.assertRaises(ApplicationError):
            line.delete()

    def test_cannot_add_line_to_posted_journal(self):
        entry = self._balanced_entry()
        entry = post_journal_entry(journal_entry=entry)
        with self.assertRaises(ApplicationError):
            add_journal_line(journal_entry=entry, account=self.accounts["bank"], debit=Decimal("10"))

    def test_debit_equals_credit_for_every_posted_journal(self):
        entry = self._balanced_entry(Decimal("250"))
        entry = post_journal_entry(journal_entry=entry)
        total_debit = sum((line.debit for line in entry.lines.all()), Decimal("0"))
        total_credit = sum((line.credit for line in entry.lines.all()), Decimal("0"))
        self.assertEqual(total_debit, total_credit)


class JournalReversalTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=self.accounts["expense_default"], debit=Decimal("100"))
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], credit=Decimal("100"))
        self.original = post_journal_entry(journal_entry=entry)

    def test_reversal_swaps_debit_and_credit(self):
        reversal = reverse_journal_entry(original=self.original, actor=self.owner)
        expense_line = reversal.lines.get(account=self.accounts["expense_default"])
        cash_line = reversal.lines.get(account=self.accounts["cash"])
        self.assertEqual(expense_line.credit, Decimal("100"))
        self.assertEqual(cash_line.debit, Decimal("100"))

    def test_reversal_is_posted_immediately(self):
        reversal = reverse_journal_entry(original=self.original)
        self.assertEqual(reversal.status, JournalEntryStatus.POSTED)

    def test_original_marked_reversed(self):
        reverse_journal_entry(original=self.original)
        self.original.refresh_from_db()
        self.assertEqual(self.original.status, JournalEntryStatus.REVERSED)

    def test_original_lines_untouched(self):
        reverse_journal_entry(original=self.original)
        self.original.refresh_from_db()
        expense_line = self.original.lines.get(account=self.accounts["expense_default"])
        self.assertEqual(expense_line.debit, Decimal("100"))

    def test_reversal_references_original(self):
        reversal = reverse_journal_entry(original=self.original)
        self.assertEqual(reversal.reverses_id, self.original.pk)

    def test_cannot_reverse_twice(self):
        reverse_journal_entry(original=self.original)
        with self.assertRaises(ApplicationError):
            reverse_journal_entry(original=self.original)

    def test_cannot_reverse_a_draft_entry(self):
        draft = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-16")
        with self.assertRaises(ApplicationError):
            reverse_journal_entry(original=draft)

    def test_reversal_posts_into_currently_open_period_when_original_period_closed(self):
        close_period(period=self.original.accounting_period)
        reversal = reverse_journal_entry(original=self.original, entry_date="2026-02-10")
        self.assertEqual(reversal.accounting_period.period_number, 2)
