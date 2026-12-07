"""ExpenseCategory service layer (Phase 16 spec section 6)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import ExpenseCategory

logger = logging.getLogger("erpfornepal.expenses")


def _check_code_unique(tenant, code, *, exclude_pk=None):
    qs = ExpenseCategory.objects.filter(tenant=tenant, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"An expense category with code '{code}' already exists in this tenant.")


def _validate_no_cycle(*, category_pk, parent):
    """Walks the proposed parent's own ancestor chain — if the category
    being saved would appear in its own ancestry, reject it (spec
    section 6: 'Prevent circular parent relationships')."""
    node = parent
    seen = set()
    while node is not None:
        if node.pk == category_pk:
            raise ApplicationError("This would create a circular category hierarchy.")
        if node.pk in seen:
            break  # An already-broken chain elsewhere — nothing more to learn by continuing.
        seen.add(node.pk)
        node = node.parent


@transaction.atomic
def create_expense_category(*, tenant, name, code, parent=None, **fields):
    _check_code_unique(tenant, code)
    if parent is not None:
        if parent.tenant_id != tenant.id:
            raise ApplicationError("This parent category does not belong to the current tenant.")
        _validate_no_cycle(category_pk=None, parent=parent)

    category = ExpenseCategory(tenant=tenant, name=name, code=code, parent=parent, **fields)
    category.full_clean(exclude=["tenant"])
    category.save()
    logger.info("expenses.category_created", extra={"category_id": category.pk, "tenant_id": tenant.pk})
    return category


@transaction.atomic
def update_expense_category(*, category, code=..., parent=..., **fields):
    if code is not ...:
        _check_code_unique(category.tenant, code, exclude_pk=category.pk)
        category.code = code
    if parent is not ...:
        if parent is not None:
            if parent.tenant_id != category.tenant_id:
                raise ApplicationError("This parent category does not belong to the current tenant.")
            _validate_no_cycle(category_pk=category.pk, parent=parent)
        category.parent = parent
    for field, value in fields.items():
        setattr(category, field, value)
    category.full_clean(exclude=["tenant"])
    category.save()
    logger.info("expenses.category_updated", extra={"category_id": category.pk})
    return category


@transaction.atomic
def deactivate_expense_category(*, category):
    category.is_active = False
    category.save(update_fields=["is_active", "updated_at"])
    logger.info("expenses.category_deactivated", extra={"category_id": category.pk})
    return category


@transaction.atomic
def activate_expense_category(*, category):
    category.is_active = True
    category.save(update_fields=["is_active", "updated_at"])
    logger.info("expenses.category_activated", extra={"category_id": category.pk})
    return category
