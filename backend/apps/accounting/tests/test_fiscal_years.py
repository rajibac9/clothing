from datetime import date, timedelta

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.accounting.models import AccountingPeriodStatus, FiscalYearStatus
from apps.accounting.services import close_fiscal_year, close_period, create_fiscal_year, open_period

from .factories import make_fiscal_year, make_tenant_with_business


class FiscalYearServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_fiscal_year_generates_monthly_periods(self):
        fiscal_year = make_fiscal_year(self.tenant, self.business, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31))
        self.assertEqual(fiscal_year.periods.count(), 12)
        first = fiscal_year.periods.order_by("period_number").first()
        self.assertEqual(first.start_date, date(2026, 1, 1))
        self.assertEqual(first.end_date, date(2026, 1, 31))
        last = fiscal_year.periods.order_by("period_number").last()
        self.assertEqual(last.end_date, date(2026, 12, 31))

    def test_non_calendar_fiscal_year(self):
        """spec: 'Do not assume every business uses January-December.'"""
        fiscal_year = make_fiscal_year(self.tenant, self.business, start_date=date(2026, 7, 1), end_date=date(2027, 6, 30))
        self.assertEqual(fiscal_year.periods.count(), 12)

    def test_invalid_dates_rejected(self):
        with self.assertRaises(ApplicationError):
            create_fiscal_year(tenant=self.tenant, business=self.business, name="Bad", start_date=date(2026, 12, 31), end_date=date(2026, 1, 1))

    def test_overlapping_fiscal_years_rejected(self):
        make_fiscal_year(self.tenant, self.business, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31))
        with self.assertRaises(ApplicationError):
            create_fiscal_year(tenant=self.tenant, business=self.business, name="FY2026b", start_date=date(2026, 6, 1), end_date=date(2027, 5, 31))

    def test_non_overlapping_fiscal_years_allowed(self):
        make_fiscal_year(self.tenant, self.business, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31))
        fy2 = create_fiscal_year(tenant=self.tenant, business=self.business, name="FY2027", start_date=date(2027, 1, 1), end_date=date(2027, 12, 31))
        self.assertEqual(fy2.status, FiscalYearStatus.OPEN)

    def test_only_one_current_fiscal_year(self):
        fy1 = make_fiscal_year(self.tenant, self.business, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31), is_current=True)
        fy2 = create_fiscal_year(
            tenant=self.tenant, business=self.business, name="FY2027", start_date=date(2027, 1, 1), end_date=date(2027, 12, 31), is_current=True
        )
        fy1.refresh_from_db()
        self.assertFalse(fy1.is_current)
        self.assertTrue(fy2.is_current)

    def test_close_fiscal_year_requires_all_periods_closed(self):
        fiscal_year = make_fiscal_year(self.tenant, self.business)
        with self.assertRaises(ApplicationError):
            close_fiscal_year(fiscal_year=fiscal_year)

    def test_close_fiscal_year_after_all_periods_closed(self):
        fiscal_year = make_fiscal_year(self.tenant, self.business)
        for period in fiscal_year.periods.all():
            close_period(period=period)
        fiscal_year = close_fiscal_year(fiscal_year=fiscal_year, closed_by=self.owner)
        self.assertEqual(fiscal_year.status, FiscalYearStatus.CLOSED)
        self.assertFalse(fiscal_year.is_current)

    def test_cannot_close_already_closed_fiscal_year(self):
        fiscal_year = make_fiscal_year(self.tenant, self.business)
        for period in fiscal_year.periods.all():
            close_period(period=period)
        close_fiscal_year(fiscal_year=fiscal_year)
        with self.assertRaises(ApplicationError):
            close_fiscal_year(fiscal_year=fiscal_year)


class AccountingPeriodServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.fiscal_year = make_fiscal_year(self.tenant, self.business)

    def test_periods_do_not_overlap(self):
        periods = list(self.fiscal_year.periods.order_by("period_number"))
        for a, b in zip(periods, periods[1:]):
            self.assertEqual(a.end_date + timedelta(days=1), b.start_date)

    def test_close_period(self):
        period = self.fiscal_year.periods.first()
        period = close_period(period=period, closed_by=self.owner)
        self.assertEqual(period.status, AccountingPeriodStatus.CLOSED)

    def test_cannot_close_already_closed_period(self):
        period = close_period(period=self.fiscal_year.periods.first())
        with self.assertRaises(ApplicationError):
            close_period(period=period)

    def test_reopen_closed_period(self):
        period = close_period(period=self.fiscal_year.periods.first())
        period = open_period(period=period, actor=self.owner)
        self.assertEqual(period.status, AccountingPeriodStatus.OPEN)

    def test_cannot_change_period_status_once_fiscal_year_closed(self):
        for period in self.fiscal_year.periods.all():
            close_period(period=period)
        close_fiscal_year(fiscal_year=self.fiscal_year)
        with self.assertRaises(ApplicationError):
            open_period(period=self.fiscal_year.periods.first())
