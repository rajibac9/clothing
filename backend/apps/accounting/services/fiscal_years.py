"""
FiscalYear service layer (Phase 17 spec section 9).

PERIODS ARE AUTO-GENERATED, NEVER MANUALLY CREATED ONE AT A TIME: spec
section 35's own suggested permission list for periods is `{view, open,
close}` — no `.create` — which only makes sense if periods are always
produced as a side effect of creating their fiscal year, never a
separate step. `create_fiscal_year()` splits `[start_date, end_date]`
into consecutive calendar-month `AccountingPeriod` rows (the last one
absorbing any partial-month remainder), using the same
`common.utilities.dates.add_months()` helper Phase 16's own recurring-
expense scheduling already established (Development Rule 33).
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError
from common.utilities.dates import add_months

from ..models import AccountingPeriod, FiscalYear, FiscalYearStatus

logger = logging.getLogger("erpfornepal.accounting")


def _validate_no_overlap(business, start_date, end_date, *, exclude_pk=None):
    qs = FiscalYear.objects.filter(business=business, start_date__lte=end_date, end_date__gte=start_date)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError("This fiscal year's dates overlap an existing fiscal year for this business.")


def _generate_periods(fiscal_year):
    cursor = fiscal_year.start_date
    number = 1
    while cursor <= fiscal_year.end_date:
        next_month_start = add_months(cursor, 1)
        period_end = min(next_month_start - timezone.timedelta(days=1), fiscal_year.end_date)
        AccountingPeriod.objects.create(
            fiscal_year=fiscal_year,
            name=cursor.strftime("%B %Y"),
            period_number=number,
            start_date=cursor,
            end_date=period_end,
        )
        cursor = period_end + timezone.timedelta(days=1)
        number += 1


@transaction.atomic
def create_fiscal_year(*, tenant, business, name, start_date, end_date, is_current=False):
    if business.tenant_id != tenant.id:
        raise ApplicationError("This business does not belong to the current tenant.")
    if start_date >= end_date:
        raise ApplicationError("start_date must be before end_date.")
    _validate_no_overlap(business, start_date, end_date)

    if is_current:
        FiscalYear.objects.filter(business=business, is_current=True).update(is_current=False)

    fiscal_year = FiscalYear(business=business, name=name, start_date=start_date, end_date=end_date, is_current=is_current)
    fiscal_year.full_clean(exclude=["business"])
    fiscal_year.save()
    _generate_periods(fiscal_year)
    logger.info("accounting.fiscal_year_created", extra={"fiscal_year_id": fiscal_year.pk, "tenant_id": tenant.pk})
    return fiscal_year


@transaction.atomic
def update_fiscal_year(*, fiscal_year, name=..., is_current=...):
    if name is not ...:
        fiscal_year.name = name
    if is_current is not ...:
        if is_current:
            FiscalYear.objects.filter(business=fiscal_year.business_id, is_current=True).exclude(pk=fiscal_year.pk).update(is_current=False)
        fiscal_year.is_current = is_current
    fiscal_year.full_clean(exclude=["business"])
    fiscal_year.save()
    logger.info("accounting.fiscal_year_updated", extra={"fiscal_year_id": fiscal_year.pk})
    return fiscal_year


@transaction.atomic
def close_fiscal_year(*, fiscal_year, closed_by=None):
    """The safe foundation (spec section 43) — validates every period is
    closed and flips the fiscal year to CLOSED. Deliberately does NOT
    post an automatic closing journal (zeroing Revenue/Expense into
    Retained Earnings) — see `services/reports.py:balance_sheet()`'s own
    docstring for how current-period profit is represented in reporting
    instead until a future phase adds a real closing-journal mechanism."""
    fiscal_year = FiscalYear.objects.select_for_update().get(pk=fiscal_year.pk)
    if fiscal_year.status == FiscalYearStatus.CLOSED:
        raise ApplicationError("This fiscal year is already closed.")
    open_periods = fiscal_year.periods.exclude(status="closed")
    if open_periods.exists():
        raise ApplicationError("Every accounting period must be closed before its fiscal year can be closed.")

    fiscal_year.status = FiscalYearStatus.CLOSED
    fiscal_year.is_current = False
    fiscal_year.closed_by = closed_by
    fiscal_year.closed_at = timezone.now()
    fiscal_year.save(update_fields=["status", "is_current", "closed_by", "closed_at"])
    logger.info("accounting.fiscal_year_closed", extra={"fiscal_year_id": fiscal_year.pk})
    return fiscal_year
