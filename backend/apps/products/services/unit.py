import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import Unit

logger = logging.getLogger("erpfornepal.products")


class UnitService:
    @staticmethod
    @transaction.atomic
    def create_unit(*, tenant, code, name, **fields):
        if Unit.objects.filter(tenant=tenant, code__iexact=code).exists() or Unit.objects.filter(
            tenant=None, code__iexact=code
        ).exists():
            raise ApplicationError(f"A unit with code '{code}' already exists (system or tenant-defined).")

        unit = Unit(tenant=tenant, code=code, name=name, is_system=False, **fields)
        unit.full_clean(exclude=["tenant"])
        unit.save()
        logger.info("products.unit_created", extra={"unit_id": unit.pk, "tenant_id": tenant.pk})
        return unit

    @staticmethod
    @transaction.atomic
    def update_unit(*, unit, **fields):
        if unit.is_system:
            raise ApplicationError("System units cannot be modified.")
        for field, value in fields.items():
            setattr(unit, field, value)
        unit.full_clean(exclude=["tenant"])
        unit.save()
        logger.info("products.unit_updated", extra={"unit_id": unit.pk})
        return unit

    @staticmethod
    @transaction.atomic
    def deactivate_unit(*, unit):
        if unit.is_system:
            raise ApplicationError("System units cannot be deactivated.")
        if unit.products.exists():
            raise ApplicationError("This unit is assigned to at least one product — cannot deactivate it.")
        unit.is_active = False
        unit.save(update_fields=["is_active", "updated_at"])
        logger.info("products.unit_deactivated", extra={"unit_id": unit.pk})
        return unit
