"""
Generates one Expense for every active RecurringExpenseTemplate whose
next_run_date has arrived (Phase 16 spec section 21). Schedule-agnostic
by design — this project has no Celery/task-queue configured anywhere
(checked before writing this), so invoking this safely, repeatedly, is
left to whatever future infrastructure adds a scheduler (a cron job,
Celery beat, ...); this command itself never runs anything on its own
and is always safe to call more than once a day (any template already
generated today will have moved its own next_run_date forward, so it
simply won't match `next_run_date__lte=today` a second time).
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.expenses.models import RecurringExpenseTemplate
from apps.expenses.services import generate_expense_from_template
from common.exceptions.exceptions import ApplicationError


class Command(BaseCommand):
    help = "Generate Expense records for every active recurring template whose next_run_date has arrived."

    def handle(self, *args, **options):
        today = timezone.now().date()
        due = RecurringExpenseTemplate.objects.filter(is_active=True, next_run_date__lte=today)

        generated = 0
        skipped = 0
        for template in due:
            try:
                generate_expense_from_template(template=template)
                generated += 1
            except ApplicationError as exc:
                skipped += 1
                self.stderr.write(self.style.WARNING(f"Skipped template {template.pk}: {exc}"))

        self.stdout.write(self.style.SUCCESS(f"Recurring expense generation complete: {generated} generated, {skipped} skipped."))
