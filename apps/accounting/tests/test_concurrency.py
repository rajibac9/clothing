"""
Phase 17 spec section 40 — concurrent posting/reversal must serialize,
never produce a partially-posted or double-reversed journal.
TransactionTestCase for the same reason as every other concurrency
suite in this project.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.accounting.models import JournalEntry, JournalEntryStatus
from apps.accounting.services import add_journal_line, create_journal_entry, post_journal_entry, reverse_journal_entry

from .factories import make_full_accounting_setup


class JournalPostingConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=Decimal("100"))
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("100"))
        self.entry = entry

    def test_two_concurrent_post_requests_only_one_succeeds(self):
        results = []

        def _post():
            try:
                post_journal_entry(journal_entry=self.entry, actor=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_post)
        thread_b = threading.Thread(target=_post)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        entry = JournalEntry.objects.get(pk=self.entry.pk)
        self.assertEqual(entry.status, JournalEntryStatus.POSTED)


class JournalReversalConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-15")
        add_journal_line(journal_entry=entry, account=self.accounts["cash"], debit=Decimal("100"))
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("100"))
        self.entry = post_journal_entry(journal_entry=entry, actor=self.owner)

    def test_two_concurrent_reversal_requests_only_one_succeeds(self):
        results = []

        def _reverse():
            try:
                reverse_journal_entry(original=self.entry, actor=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_reverse)
        thread_b = threading.Thread(target=_reverse)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        reversal_count = JournalEntry.objects.filter(reverses=self.entry).count()
        self.assertEqual(reversal_count, 1)
