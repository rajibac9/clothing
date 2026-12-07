"""
Journal reversal (Phase 17 spec section 16). The original is NEVER
edited — a reversal is a brand-new `JournalEntry` with every line's
debit/credit swapped, posted immediately (there is nothing left to
decide once the mirrored lines are known, so leaving it sitting as an
editable DRAFT would only be a needless extra step — the same reasoning
`SalesReturn`'s own `complete_return()` refund composition already
applies).

`JournalEntry.reverses` is a `OneToOneField` (see that model's own
docstring) — "cannot reverse twice" is enforced by the database itself,
not just application logic.

CONTROLLED POLICY FOR A CLOSED ORIGINAL PERIOD (spec's own explicit
instruction: "follow a controlled reversal policy rather than modifying
history"): the reversal posts into `entry_date` (defaulting to today),
resolved to WHATEVER period is currently open — never by force-reopening
the original's now-closed period. The original's own historical period
assignment never changes.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import JournalEntry, JournalEntryStatus
from .journal import add_journal_line, create_journal_entry, post_journal_entry

logger = logging.getLogger("erpfornepal.accounting")


@transaction.atomic
def reverse_journal_entry(*, original, actor=None, entry_date=None, description=""):
    original = JournalEntry.objects.select_for_update().get(pk=original.pk)
    if original.status != JournalEntryStatus.POSTED:
        raise ApplicationError(f"Only a POSTED journal entry can be reversed (this one is '{original.status}').")
    if JournalEntry.objects.filter(reverses=original).exists():
        raise ApplicationError("This journal entry has already been reversed.")

    tenant = original.business.tenant
    entry_date = entry_date or timezone.now().date()
    lines = list(original.lines.all())

    reversal = create_journal_entry(
        tenant=tenant, business=original.business, entry_date=entry_date,
        description=description or f"Reversal of {original.journal_number}",
        reference=original.journal_number, source_type=original.source_type,
        source_id=f"reversal-{original.pk}", created_by=actor,
    )
    reversal.reverses = original
    reversal.save(update_fields=["reverses"])

    for line in lines:
        add_journal_line(
            journal_entry=reversal, account=line.account, debit=line.credit, credit=line.debit,
            description=f"Reversal: {line.description}" if line.description else "Reversal",
            currency=line.currency, reference=line.reference,
            customer=line.customer, supplier=line.supplier, branch=line.branch, warehouse=line.warehouse,
        )

    reversal = post_journal_entry(journal_entry=reversal, actor=actor)

    original.status = JournalEntryStatus.REVERSED
    original.save(update_fields=["status", "updated_at"])

    logger.info("accounting.journal_reversed", extra={"original_id": original.pk, "reversal_id": reversal.pk})
    return reversal
