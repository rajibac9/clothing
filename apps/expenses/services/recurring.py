"""
RecurringExpenseTemplate service layer (Phase 16 spec section 21).

NO SCHEDULING ENGINE (checked first, per spec section 4 — this project
has no Celery/task-queue configured anywhere): `generate_expense_from_template()`
generates exactly ONE `Expense` for the template's CURRENT
`next_run_date`, then advances the schedule — both inside one
`select_for_update()`-locked transaction, so two concurrent calls
serialize (one generates-and-advances, the other then sees the
ALREADY-advanced date and correctly generates the NEXT period, never a
duplicate of the same one). `apps/expenses/management/commands/
generate_recurring_expenses.py` is the plain, schedule-agnostic command
a future cron/Celery-beat setup invokes; nothing here invents one.

GENERATED EXPENSES ARE NORMAL, DRAFT EXPENSES (spec's own explicit
requirement: "Do not automatically mark generated expenses as PAID") —
this function is a thin wrapper around `create_expense()`, reusing its
idempotency-key mechanism (`recurring-{template.pk}-{run_date}`) rather
than inventing a second one.
"""

import calendar
import logging
from datetime import timedelta

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import RecurringExpenseTemplate, RecurringFrequency
from .expenses import create_expense

logger = logging.getLogger("erpfornepal.expenses")


def _add_months(date, months):
    month_index = date.month - 1 + months
    year = date.year + month_index // 12
    month = month_index % 12 + 1
    day = min(date.day, calendar.monthrange(year, month)[1])
    return date.replace(year=year, month=month, day=day)


def _advance_date(date, frequency):
    if frequency == RecurringFrequency.WEEKLY:
        return date + timedelta(weeks=1)
    if frequency == RecurringFrequency.MONTHLY:
        return _add_months(date, 1)
    if frequency == RecurringFrequency.QUARTERLY:
        return _add_months(date, 3)
    if frequency == RecurringFrequency.YEARLY:
        return _add_months(date, 12)
    raise ApplicationError(f"Unknown recurrence frequency '{frequency}'.")


@transaction.atomic
def create_recurring_template(*, tenant, business, category, currency, subtotal, frequency, start_date, **fields):
    from .expenses import validate_expense_context

    validate_expense_context(
        tenant=tenant, business=business, category=category, payee=fields.get("payee"),
        branch=fields.get("branch"), warehouse=fields.get("warehouse"), payment_method=fields.get("payment_method"),
    )
    template = RecurringExpenseTemplate(
        business=business, category=category, currency=currency, subtotal=subtotal, frequency=frequency,
        start_date=start_date, next_run_date=fields.pop("next_run_date", start_date), **fields,
    )
    template.full_clean()
    template.save()
    logger.info("expenses.recurring_template_created", extra={"template_id": template.pk, "tenant_id": tenant.pk})
    return template


@transaction.atomic
def update_recurring_template(*, template, **fields):
    for field, value in fields.items():
        setattr(template, field, value)
    template.full_clean()
    template.save()
    logger.info("expenses.recurring_template_updated", extra={"template_id": template.pk})
    return template


@transaction.atomic
def deactivate_recurring_template(*, template):
    template.is_active = False
    template.save(update_fields=["is_active", "updated_at"])
    logger.info("expenses.recurring_template_deactivated", extra={"template_id": template.pk})
    return template


@transaction.atomic
def activate_recurring_template(*, template):
    template.is_active = True
    template.save(update_fields=["is_active", "updated_at"])
    logger.info("expenses.recurring_template_activated", extra={"template_id": template.pk})
    return template


@transaction.atomic
def generate_expense_from_template(*, template, actor=None):
    template = RecurringExpenseTemplate.objects.select_for_update().get(pk=template.pk)
    if not template.is_active:
        raise ApplicationError("This recurring expense template is not active.")
    if template.end_date is not None and template.next_run_date > template.end_date:
        raise ApplicationError("This recurring expense template has reached its end date.")

    tenant = template.business.tenant
    run_date = template.next_run_date

    expense = create_expense(
        tenant=tenant,
        business=template.business,
        category=template.category,
        expense_date=run_date,
        subtotal=template.subtotal,
        tax_amount=template.tax_amount,
        currency=template.currency,
        payee=template.payee,
        branch=template.branch,
        warehouse=template.warehouse,
        payment_method=template.payment_method,
        description=template.description or f"Recurring: {template.category.name}",
        notes=template.notes,
        created_by=actor,
        idempotency_key=f"recurring-{template.pk}-{run_date.isoformat()}",
    )

    template.next_run_date = _advance_date(run_date, template.frequency)
    template.save(update_fields=["next_run_date", "updated_at"])
    logger.info("expenses.recurring_expense_generated", extra={"template_id": template.pk, "expense_id": expense.pk, "run_date": run_date.isoformat()})
    return expense
