"""LoyaltyProgram CRUD + lifecycle (Phase 20 spec sections 6-7)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import LoyaltyProgram

logger = logging.getLogger("erpfornepal.loyalty")


@transaction.atomic
def create_loyalty_program(*, tenant, business, created_by=None, **fields):
    if business.tenant_id != tenant.id:
        raise ApplicationError("This business does not belong to the current tenant.")
    if fields.get("points_expiry_enabled") and not fields.get("points_expiry_days"):
        raise ApplicationError("points_expiry_days is required when points_expiry_enabled is true.")
    program = LoyaltyProgram(business=business, created_by=created_by, updated_by=created_by, **fields)
    program.full_clean()
    program.save()
    logger.info("loyalty.program_created", extra={"program_id": program.pk, "tenant_id": tenant.pk})
    return program


@transaction.atomic
def update_loyalty_program(*, program, updated_by=None, **fields):
    expiry_enabled = fields.get("points_expiry_enabled", program.points_expiry_enabled)
    expiry_days = fields.get("points_expiry_days", program.points_expiry_days)
    if expiry_enabled and not expiry_days:
        raise ApplicationError("points_expiry_days is required when points_expiry_enabled is true.")
    for field, value in fields.items():
        setattr(program, field, value)
    program.updated_by = updated_by
    program.full_clean()
    program.save()
    logger.info("loyalty.program_updated", extra={"program_id": program.pk})
    return program


@transaction.atomic
def activate_loyalty_program(*, program, actor=None):
    program.is_active = True
    program.updated_by = actor
    program.save(update_fields=["is_active", "updated_by", "updated_at"])
    logger.info("loyalty.program_activated", extra={"program_id": program.pk})
    return program


@transaction.atomic
def deactivate_loyalty_program(*, program, actor=None):
    program.is_active = False
    program.updated_by = actor
    program.save(update_fields=["is_active", "updated_by", "updated_at"])
    logger.info("loyalty.program_deactivated", extra={"program_id": program.pk})
    return program


@transaction.atomic
def delete_loyalty_program(*, program):
    if program.accounts.exists():
        raise ApplicationError("Cannot delete a program that already has member accounts — deactivate it instead.")
    program.delete()
