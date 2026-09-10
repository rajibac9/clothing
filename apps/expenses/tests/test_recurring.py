from datetime import date
from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.expenses.models import Expense, ExpenseStatus
from apps.expenses.services import (
    activate_recurring_template,
    create_recurring_template,
    deactivate_recurring_template,
    generate_expense_from_template,
)
from apps.expenses.services.recurring import _add_months

from .factories import make_category, make_tenant_with_business


class RecurringTemplateServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant, name="Rent", code="RENTCAT")

    def _make_template(self, **fields):
        fields.setdefault("frequency", "monthly")
        fields.setdefault("start_date", date(2026, 1, 1))
        fields.setdefault("next_run_date", date(2026, 1, 1))
        return create_recurring_template(
            tenant=self.tenant, business=self.business, category=self.category, currency="NPR",
            subtotal=Decimal("500"), created_by=self.owner, **fields,
        )

    def test_create_template(self):
        template = self._make_template()
        self.assertTrue(template.is_active)
        self.assertEqual(template.next_run_date, date(2026, 1, 1))

    def test_generate_creates_draft_expense(self):
        template = self._make_template()
        expense = generate_expense_from_template(template=template, actor=self.owner)
        self.assertEqual(expense.status, ExpenseStatus.DRAFT)
        self.assertEqual(expense.expense_date, date(2026, 1, 1))
        self.assertEqual(expense.subtotal, Decimal("500.0000"))

    def test_generate_never_marks_paid(self):
        template = self._make_template()
        expense = generate_expense_from_template(template=template)
        self.assertNotEqual(expense.status, ExpenseStatus.PAID)

    def test_generate_advances_next_run_date_monthly(self):
        template = self._make_template(frequency="monthly")
        generate_expense_from_template(template=template)
        template.refresh_from_db()
        self.assertEqual(template.next_run_date, date(2026, 2, 1))

    def test_generate_advances_next_run_date_weekly(self):
        template = self._make_template(frequency="weekly", start_date=date(2026, 1, 1), next_run_date=date(2026, 1, 1))
        generate_expense_from_template(template=template)
        template.refresh_from_db()
        self.assertEqual(template.next_run_date, date(2026, 1, 8))

    def test_generate_advances_next_run_date_quarterly(self):
        template = self._make_template(frequency="quarterly", start_date=date(2026, 1, 31), next_run_date=date(2026, 1, 31))
        generate_expense_from_template(template=template)
        template.refresh_from_db()
        self.assertEqual(template.next_run_date, date(2026, 4, 30))

    def test_generate_advances_next_run_date_yearly(self):
        template = self._make_template(frequency="yearly", start_date=date(2026, 3, 15), next_run_date=date(2026, 3, 15))
        generate_expense_from_template(template=template)
        template.refresh_from_db()
        self.assertEqual(template.next_run_date, date(2027, 3, 15))

    def test_month_end_edge_case(self):
        # Jan 31 + 1 month has no "Feb 31" — clamps to Feb 28 (2026 is not a leap year).
        self.assertEqual(_add_months(date(2026, 1, 31), 1), date(2026, 2, 28))

    def test_repeated_generation_for_same_period_is_idempotent(self):
        """Calling generate twice for the SAME next_run_date snapshot
        (simulating a retried request) must never create two Expense
        rows — spec section 21/30's own duplicate-generation requirement."""
        template = self._make_template()
        run_date = template.next_run_date
        first = generate_expense_from_template(template=template)
        template.refresh_from_db()
        template.next_run_date = run_date  # simulate a retry racing before the advance was visible
        template.save(update_fields=["next_run_date"])
        second = generate_expense_from_template(template=template)
        self.assertEqual(first.pk, second.pk)

    def test_inactive_template_cannot_generate(self):
        template = deactivate_recurring_template(template=self._make_template())
        with self.assertRaises(ApplicationError):
            generate_expense_from_template(template=template)

    def test_reactivated_template_can_generate_again(self):
        template = self._make_template()
        deactivate_recurring_template(template=template)
        template = activate_recurring_template(template=template)
        expense = generate_expense_from_template(template=template)
        self.assertIsInstance(expense, Expense)

    def test_end_date_stops_generation(self):
        template = self._make_template(end_date=date(2025, 12, 31))
        with self.assertRaises(ApplicationError):
            generate_expense_from_template(template=template)
