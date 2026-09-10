"""ExpensePayee service layer (Phase 16 spec section 7)."""

import logging

from django.db import transaction

from ..models import ExpensePayee

logger = logging.getLogger("erpfornepal.expenses")


@transaction.atomic
def create_expense_payee(*, tenant, name, **fields):
    payee = ExpensePayee(tenant=tenant, name=name, **fields)
    payee.full_clean(exclude=["tenant"])
    payee.save()
    logger.info("expenses.payee_created", extra={"payee_id": payee.pk, "tenant_id": tenant.pk})
    return payee


@transaction.atomic
def update_expense_payee(*, payee, **fields):
    for field, value in fields.items():
        setattr(payee, field, value)
    payee.full_clean(exclude=["tenant"])
    payee.save()
    logger.info("expenses.payee_updated", extra={"payee_id": payee.pk})
    return payee


@transaction.atomic
def deactivate_expense_payee(*, payee):
    payee.is_active = False
    payee.save(update_fields=["is_active", "updated_at"])
    logger.info("expenses.payee_deactivated", extra={"payee_id": payee.pk})
    return payee


@transaction.atomic
def activate_expense_payee(*, payee):
    payee.is_active = True
    payee.save(update_fields=["is_active", "updated_at"])
    logger.info("expenses.payee_activated", extra={"payee_id": payee.pk})
    return payee
