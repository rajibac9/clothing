"""
POSRegister service layer — mirrors apps.warehouses.services'
shape (explicit code-uniqueness precheck, branch/warehouse-belongs-to-
this-business validation).
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import POSRegister

logger = logging.getLogger("erpfornepal.pos")


def _check_code_unique(business, code, *, exclude_pk=None):
    qs = POSRegister.objects.filter(business=business, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"A register with code '{code}' already exists in this business.")


def _validate_branch_warehouse(business, branch, warehouse):
    if branch.business_id != business.id:
        raise ApplicationError("This branch does not belong to the current business.")
    if warehouse.business_id != business.id:
        raise ApplicationError("This warehouse does not belong to the current business.")


@transaction.atomic
def create_register(*, business, branch, warehouse, name, code, **fields):
    _validate_branch_warehouse(business, branch, warehouse)
    _check_code_unique(business, code)
    register = POSRegister(business=business, branch=branch, warehouse=warehouse, name=name, code=code, **fields)
    register.full_clean(exclude=["business"])
    register.save()
    logger.info("pos.register_created", extra={"register_id": register.pk, "business_id": business.pk})
    return register


@transaction.atomic
def update_register(*, register, branch=..., warehouse=..., code=..., **fields):
    if branch is not ...:
        register.branch = branch
    if warehouse is not ...:
        register.warehouse = warehouse
    if branch is not ... or warehouse is not ...:
        _validate_branch_warehouse(register.business, register.branch, register.warehouse)
    if code is not ...:
        _check_code_unique(register.business, code, exclude_pk=register.pk)
        register.code = code

    for field, value in fields.items():
        setattr(register, field, value)

    register.full_clean(exclude=["business"])
    register.save()
    logger.info("pos.register_updated", extra={"register_id": register.pk})
    return register


@transaction.atomic
def activate_register(*, register):
    register.is_active = True
    register.save(update_fields=["is_active", "updated_at"])
    logger.info("pos.register_activated", extra={"register_id": register.pk})
    return register


@transaction.atomic
def deactivate_register(*, register):
    register.is_active = False
    register.save(update_fields=["is_active", "updated_at"])
    logger.info("pos.register_deactivated", extra={"register_id": register.pk})
    return register
