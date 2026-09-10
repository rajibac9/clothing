"""AccountingPeriod service layer (Phase 17 spec section 10)."""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import AccountingPeriod, AccountingPeriodStatus

logger = logging.getLogger("erpfornepal.accounting")


def period_for_date(business, entry_date):
    """The one place a `JournalEntry`'s period is resolved from its own
    `entry_date` — never client-selectable (spec's own 'never trust the
    frontend' discipline applied to period assignment, not just
    debit/credit totals)."""
    period = AccountingPeriod.objects.filter(
        fiscal_year__business=business, start_date__lte=entry_date, end_date__gte=entry_date
    ).select_related("fiscal_year").first()
    if period is None:
        raise ApplicationError(f"No accounting period covers {entry_date} — create a fiscal year that includes this date first.")
    return period


@transaction.atomic
def close_period(*, period, closed_by=None):
    period = AccountingPeriod.objects.select_for_update().get(pk=period.pk)
    if period.status == AccountingPeriodStatus.CLOSED:
        raise ApplicationError("This period is already closed.")
    if period.fiscal_year.status == "closed":
        raise ApplicationError("Cannot change a period's status once its fiscal year is closed.")
    period.status = AccountingPeriodStatus.CLOSED
    period.closed_by = closed_by
    period.closed_at = timezone.now()
    period.save(update_fields=["status", "closed_by", "closed_at"])
    logger.info("accounting.period_closed", extra={"period_id": period.pk})
    return period


@transaction.atomic
def open_period(*, period, actor=None):
    """Controlled reopening (spec section 35 lists `.open` as its own
    permission, distinct from closing) — an explicit, audited, rare
    operation; not part of the normal one-way lifecycle."""
    period = AccountingPeriod.objects.select_for_update().get(pk=period.pk)
    if period.status == AccountingPeriodStatus.OPEN:
        raise ApplicationError("This period is already open.")
    if period.fiscal_year.status == "closed":
        raise ApplicationError("Cannot reopen a period whose fiscal year is closed.")
    period.status = AccountingPeriodStatus.OPEN
    period.closed_by = None
    period.closed_at = None
    period.save(update_fields=["status", "closed_by", "closed_at"])
    logger.info("accounting.period_reopened", extra={"period_id": period.pk, "actor_id": getattr(actor, "pk", None)})
    return period
