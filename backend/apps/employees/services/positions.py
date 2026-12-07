"""JobPosition service layer (Phase 18 spec section 12)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import JobPosition

logger = logging.getLogger("erpfornepal.employees")


def _check_code_unique(business, code, *, exclude_pk=None):
    qs = JobPosition.objects.filter(business=business, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"A job position with code '{code}' already exists in this business.")


@transaction.atomic
def create_job_position(*, business, name, code, department=None, **fields):
    _check_code_unique(business, code)
    if department is not None and department.business_id != business.id:
        raise ApplicationError("This department does not belong to the current business.")

    position = JobPosition(business=business, name=name, code=code, department=department, **fields)
    position.full_clean(exclude=["business"])
    position.save()
    logger.info("employees.position_created", extra={"position_id": position.pk, "business_id": business.pk})
    return position


@transaction.atomic
def update_job_position(*, position, code=..., department=..., **fields):
    if code is not ...:
        _check_code_unique(position.business, code, exclude_pk=position.pk)
        position.code = code
    if department is not ...:
        if department is not None and department.business_id != position.business_id:
            raise ApplicationError("This department does not belong to the current business.")
        position.department = department

    for field, value in fields.items():
        setattr(position, field, value)
    position.full_clean(exclude=["business"])
    position.save()
    logger.info("employees.position_updated", extra={"position_id": position.pk})
    return position


@transaction.atomic
def deactivate_job_position(*, position):
    position.is_active = False
    position.save(update_fields=["is_active", "updated_at"])
    logger.info("employees.position_deactivated", extra={"position_id": position.pk})
    return position


@transaction.atomic
def activate_job_position(*, position):
    position.is_active = True
    position.save(update_fields=["is_active", "updated_at"])
    logger.info("employees.position_activated", extra={"position_id": position.pk})
    return position
