"""
Pure, dependency-free calendar-month arithmetic — promoted here
(Development Rule 33: promote a cross-cutting helper the moment a
SECOND app needs the identical rule) the moment `apps.accounting`
needed the exact same month-math `apps.expenses.services.recurring`
already implemented locally for its own recurring-template scheduling
(Phase 16). No `python-dateutil` dependency — plain stdlib `calendar`,
correctly clamping a month-end date (Jan 31 + 1 month -> Feb 28/29).
"""

import calendar


def add_months(date, months):
    month_index = date.month - 1 + months
    year = date.year + month_index // 12
    month = month_index % 12 + 1
    day = min(date.day, calendar.monthrange(year, month)[1])
    return date.replace(year=year, month=month, day=day)
