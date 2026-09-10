"""
JournalEntry / JournalEntryLine service layer — the ONE place a journal
is created, built up, and posted (Phase 17 spec sections 11-15, 45).

POSTING IS THE FULL 11-STEP CHECKLIST spec section 15 asks for,
performed in `post_journal_entry()` under a single row lock: re-fetch
and lock -> re-validate tenant/fiscal-year/period/accounts/lines ->
Decimal-safe debit=credit check -> flip to POSTED -> stamp
`posted_by`/`posted_at` -> save, all inside one `transaction.atomic()`
block, so a journal is never left partially posted.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import Account, JournalEntry, JournalEntryLine, JournalEntryStatus, JournalSourceType
from .numbering import next_journal_number
from .periods import period_for_date

logger = logging.getLogger("erpfornepal.accounting")


def _require_editable(journal_entry):
    if journal_entry.status != JournalEntryStatus.DRAFT:
        raise ApplicationError(f"This journal entry cannot be changed while it is '{journal_entry.status}'.")


def _validate_period_open(period):
    if period.fiscal_year.status != "open":
        raise ApplicationError("Cannot post into a closed fiscal year.")
    if period.status != "open":
        raise ApplicationError("Cannot post into a closed accounting period.")


@transaction.atomic
def create_journal_entry(
    *, tenant, business, entry_date, description="", reference="", source_type=JournalSourceType.MANUAL,
    source_id="", created_by=None, lines=None,
):
    if business.tenant_id != tenant.id:
        raise ApplicationError("This business does not belong to the current tenant.")

    if source_id:
        existing = JournalEntry.objects.filter(business=business, source_type=source_type, source_id=source_id).first()
        if existing is not None:
            return existing

    period = period_for_date(business, entry_date)
    _validate_period_open(period)

    journal_entry = JournalEntry(
        business=business, journal_number=next_journal_number(tenant=tenant), entry_date=entry_date,
        fiscal_year=period.fiscal_year, accounting_period=period, description=description, reference=reference,
        source_type=source_type, source_id=source_id, created_by=created_by,
    )
    journal_entry.full_clean(exclude=["business", "journal_number"])
    journal_entry.save()

    for line_data in lines or []:
        add_journal_line(journal_entry=journal_entry, **line_data)

    logger.info("accounting.journal_created", extra={"journal_id": journal_entry.pk, "tenant_id": tenant.pk, "source_type": source_type})
    return journal_entry


@transaction.atomic
def add_journal_line(
    *, journal_entry, account, debit=Decimal("0"), credit=Decimal("0"), description="", currency="",
    reference="", customer=None, supplier=None, branch=None, warehouse=None,
):
    _require_editable(journal_entry)
    debit = Decimal(debit)
    credit = Decimal(credit)

    if account.business_id != journal_entry.business_id:
        raise ApplicationError("This account does not belong to the journal entry's business.")
    if not account.is_active:
        raise ApplicationError(f"'{account.name}' is not active and cannot receive postings.")
    if not account.allow_posting:
        raise ApplicationError(f"'{account.name}' is a header account and cannot receive postings directly.")
    if debit < 0 or credit < 0:
        raise ApplicationError("debit and credit cannot be negative.")
    if debit > 0 and credit > 0:
        raise ApplicationError("A journal line cannot have both a debit and a credit.")
    if debit == 0 and credit == 0:
        raise ApplicationError("A journal line must have either a debit or a credit.")

    line = JournalEntryLine(
        journal_entry=journal_entry, account=account, debit=debit, credit=credit, description=description,
        currency=currency, base_debit=debit, base_credit=credit, reference=reference,
        customer=customer, supplier=supplier, branch=branch, warehouse=warehouse,
    )
    line.full_clean()
    line.save()
    return line


@transaction.atomic
def remove_journal_line(*, line):
    _require_editable(line.journal_entry)
    line.delete()


@transaction.atomic
def post_journal_entry(*, journal_entry, actor=None):
    journal_entry = JournalEntry.objects.select_for_update().get(pk=journal_entry.pk)
    if journal_entry.status != JournalEntryStatus.DRAFT:
        raise ApplicationError(f"Cannot post a journal entry that is '{journal_entry.status}'.")

    lines = list(journal_entry.lines.select_related("account"))
    if len(lines) < 2:
        raise ApplicationError("A journal entry needs at least two lines to post.")

    for line in lines:
        account = Account.objects.select_for_update().get(pk=line.account_id)
        if account.business_id != journal_entry.business_id:
            raise ApplicationError("This journal entry references an account from another business.")
        if not account.is_active:
            raise ApplicationError(f"'{account.name}' is not active and cannot receive postings.")
        if not account.allow_posting:
            raise ApplicationError(f"'{account.name}' is a header account and cannot receive postings directly.")

    _validate_period_open(journal_entry.accounting_period)

    total_debit = sum((line.debit for line in lines), Decimal("0"))
    total_credit = sum((line.credit for line in lines), Decimal("0"))
    if total_debit != total_credit:
        raise ApplicationError(f"This journal entry is not balanced: total debits {total_debit} != total credits {total_credit}.")

    journal_entry.status = JournalEntryStatus.POSTED
    journal_entry.posted_by = actor
    journal_entry.posted_at = timezone.now()
    journal_entry.save(update_fields=["status", "posted_by", "posted_at", "updated_at"])
    logger.info("accounting.journal_posted", extra={"journal_id": journal_entry.pk, "total_debit": str(total_debit)})
    return journal_entry
