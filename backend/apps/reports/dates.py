"""
Business-timezone-aware report period resolution (Phase 21 spec sections
7-8, 73) — the ONE place "what does 'today' mean for this business"
gets decided. Every selector in this app calls `resolve_period()` rather
than computing date boundaries itself, so "today" always means today in
the TENANT's own configured timezone (`Tenant.timezone`, Phase 02),
never the server's.

TWO PARALLEL BOUNDARIES are returned because this ERP's own domain
models mix `DateField` (a business date with no time component —
`SalesOrder.order_date`, `Expense.expense_date`, `PurchaseOrder.
order_date`) and `DateTimeField` (`StockMovement.occurred_at`,
`PaymentTransaction.initiated_at`, `PromotionUsage.used_at`, ...):

    start_date / end_date   — plain, inclusive `date`s for filtering a
                               DateField column directly (no timezone
                               conversion needed at the SQL level once
                               the boundary date itself has been
                               correctly resolved in the business tz).
    start_at / end_at       — timezone-AWARE UTC `datetime`s for
                               filtering a DateTimeField column via
                               `__gte=start_at, __lt=end_at` (end_at is
                               EXCLUSIVE — midnight at the start of the
                               day after end_date, in the business tz).

WEEK START = MONDAY (ISO convention), QUARTERS = calendar quarters
(Jan-Mar/Apr-Jun/Jul-Sep/Oct-Dec) — both are documented, fixed
conventions, not configurable in this phase.
"""

import calendar
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.utils import timezone as django_timezone

from common.exceptions.exceptions import ApplicationError

PRESETS = (
    "today", "yesterday", "this_week", "last_week", "this_month", "last_month",
    "this_quarter", "last_quarter", "this_year", "last_year", "custom",
)


@dataclass(frozen=True)
class Period:
    label: str
    start_date: date
    end_date: date
    start_at: datetime
    end_at: datetime  # exclusive

    def previous(self):
        """The immediately-preceding period of the SAME length (spec
        section 8's comparison-period requirement) — e.g. "this month"'s
        previous is the prior calendar month, "this week"'s previous is
        the prior 7-day week. Never assumes a fixed 30-day month."""
        span_days = (self.end_date - self.start_date).days + 1
        prev_end_date = self.start_date - timedelta(days=1)
        prev_start_date = prev_end_date - timedelta(days=span_days - 1)
        tz = self.start_at.tzinfo
        return Period(
            label=f"previous_{self.label}",
            start_date=prev_start_date,
            end_date=prev_end_date,
            start_at=datetime.combine(prev_start_date, time.min, tzinfo=tz),
            end_at=datetime.combine(prev_end_date + timedelta(days=1), time.min, tzinfo=tz),
        )


def _business_tz(tenant):
    try:
        return ZoneInfo(tenant.timezone)
    except Exception:
        return ZoneInfo("UTC")


def _business_today(tenant):
    tz = _business_tz(tenant)
    return django_timezone.now().astimezone(tz).date(), tz


def _bounds(start_date, end_date, tz):
    if end_date < start_date:
        raise ApplicationError("date_to cannot be before date_from.")
    start_at = datetime.combine(start_date, time.min, tzinfo=tz)
    end_at = datetime.combine(end_date + timedelta(days=1), time.min, tzinfo=tz)
    return start_at, end_at


def resolve_period(*, tenant, preset=None, date_from=None, date_to=None):
    """`preset` is one of PRESETS; `date_from`/`date_to` (date objects)
    are required (and only used) when `preset == "custom"` or omitted
    entirely. Defaults to "this_month" when nothing is given."""
    today, tz = _business_today(tenant)
    preset = preset or ("custom" if (date_from or date_to) else "this_month")
    if preset not in PRESETS:
        raise ApplicationError(f"Unknown period preset '{preset}'.")

    if preset == "custom":
        if date_from is None or date_to is None:
            raise ApplicationError("Both date_from and date_to are required for a custom period.")
        start_date, end_date = date_from, date_to
    elif preset == "today":
        start_date = end_date = today
    elif preset == "yesterday":
        start_date = end_date = today - timedelta(days=1)
    elif preset == "this_week":
        start_date = today - timedelta(days=today.weekday())
        end_date = today
    elif preset == "last_week":
        this_week_start = today - timedelta(days=today.weekday())
        start_date = this_week_start - timedelta(days=7)
        end_date = this_week_start - timedelta(days=1)
    elif preset == "this_month":
        start_date = today.replace(day=1)
        end_date = today
    elif preset == "last_month":
        first_of_this_month = today.replace(day=1)
        end_date = first_of_this_month - timedelta(days=1)
        start_date = end_date.replace(day=1)
    elif preset == "this_quarter":
        quarter_start_month = 3 * ((today.month - 1) // 3) + 1
        start_date = today.replace(month=quarter_start_month, day=1)
        end_date = today
    elif preset == "last_quarter":
        quarter_start_month = 3 * ((today.month - 1) // 3) + 1
        this_quarter_start = today.replace(month=quarter_start_month, day=1)
        end_date = this_quarter_start - timedelta(days=1)
        prev_quarter_start_month = 3 * ((end_date.month - 1) // 3) + 1
        start_date = end_date.replace(month=prev_quarter_start_month, day=1)
    elif preset == "this_year":
        start_date = today.replace(month=1, day=1)
        end_date = today
    elif preset == "last_year":
        start_date = today.replace(year=today.year - 1, month=1, day=1)
        end_date = today.replace(year=today.year - 1, month=12, day=31)
    else:  # pragma: no cover — guarded by the PRESETS check above
        raise ApplicationError(f"Unhandled preset '{preset}'.")

    start_at, end_at = _bounds(start_date, end_date, tz)
    return Period(label=preset, start_date=start_date, end_date=end_date, start_at=start_at, end_at=end_at)


def month_bounds(year, month):
    """Plain (start_date, end_date) for one calendar month — a small
    helper for grouped trend reports, not a Period (no tz boundary
    needed once the caller already has a specific year/month to bucket)."""
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def calculate_growth(current, previous):
    """Spec section 8 — never divides by zero. Returns `None` (never
    `Infinity`/`NaN`) when there is no previous value to compare
    against; otherwise a `Decimal` percentage, positive for growth,
    negative for decline."""
    current = Decimal(current or 0)
    previous = Decimal(previous or 0)
    if previous == 0:
        return None
    return ((current - previous) / previous * Decimal("100")).quantize(Decimal("0.01"))


def safe_divide(numerator, denominator, *, places="0.01"):
    """The one shared safe-division helper for every ratio-style report
    (margin %, AOV, return rate, turnover, ...) — spec sections 11, 20,
    30, 42. Returns `None` rather than raising or producing `Infinity`/
    `NaN` when the denominator is zero."""
    numerator = Decimal(numerator or 0)
    denominator = Decimal(denominator or 0)
    if denominator == 0:
        return None
    return (numerator / denominator).quantize(Decimal(places))


def safe_percentage(numerator, denominator, *, places="0.01"):
    """Like `safe_divide()` but scaled ×100 and rounded for a
    `..._percent` field (margin %, return rate %, ...) — kept as a
    DIFFERENT function from `safe_divide()`, never the same one reused
    for both, so a genuine ratio (AOV, turnover) and a percentage can
    never be accidentally conflated at a call site."""
    numerator = Decimal(numerator or 0)
    denominator = Decimal(denominator or 0)
    if denominator == 0:
        return None
    return (numerator / denominator * Decimal("100")).quantize(Decimal(places))
