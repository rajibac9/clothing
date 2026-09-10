"""Department service layer (Phase 18 spec section 11)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import Department

logger = logging.getLogger("erpfornepal.employees")


def _check_code_unique(business, code, *, exclude_pk=None):
    qs = Department.objects.filter(business=business, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"A department with code '{code}' already exists in this business.")


def _validate_no_cycle(*, department_pk, parent):
    node = parent
    seen = set()
    while node is not None:
        if node.pk == department_pk:
            raise ApplicationError("This would create a circular department hierarchy.")
        if node.pk in seen:
            break
        seen.add(node.pk)
        node = node.parent


@transaction.atomic
def create_department(*, business, name, code, parent=None, manager=None, **fields):
    _check_code_unique(business, code)
    if parent is not None:
        if parent.business_id != business.id:
            raise ApplicationError("This parent department does not belong to the current business.")
        _validate_no_cycle(department_pk=None, parent=parent)
    if manager is not None and manager.business_id != business.id:
        raise ApplicationError("This manager does not belong to the current business.")

    department = Department(business=business, name=name, code=code, parent=parent, manager=manager, **fields)
    department.full_clean(exclude=["business"])
    department.save()
    logger.info("employees.department_created", extra={"department_id": department.pk, "business_id": business.pk})
    return department


@transaction.atomic
def update_department(*, department, code=..., parent=..., manager=..., **fields):
    if code is not ...:
        _check_code_unique(department.business, code, exclude_pk=department.pk)
        department.code = code
    if parent is not ...:
        if parent is not None:
            if parent.business_id != department.business_id:
                raise ApplicationError("This parent department does not belong to the current business.")
            _validate_no_cycle(department_pk=department.pk, parent=parent)
        department.parent = parent
    if manager is not ...:
        if manager is not None and manager.business_id != department.business_id:
            raise ApplicationError("This manager does not belong to the current business.")
        department.manager = manager

    for field, value in fields.items():
        setattr(department, field, value)
    department.full_clean(exclude=["business"])
    department.save()
    logger.info("employees.department_updated", extra={"department_id": department.pk})
    return department


@transaction.atomic
def deactivate_department(*, department):
    department.is_active = False
    department.save(update_fields=["is_active", "updated_at"])
    logger.info("employees.department_deactivated", extra={"department_id": department.pk})
    return department


@transaction.atomic
def activate_department(*, department):
    department.is_active = True
    department.save(update_fields=["is_active", "updated_at"])
    logger.info("employees.department_activated", extra={"department_id": department.pk})
    return department
