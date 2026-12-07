"""
Warehouse service layer — mirrors apps.branches.services.BranchService's
shape (atomic default-switching, safe deactivation), plus the
branch-belongs-to-this-business validation that's unique to warehouses.
"""

import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from .models import Warehouse

logger = logging.getLogger("erpfornepal.warehouses")


def _resolve_warehouse_code(business, name, preferred_code=None):
    """See apps.branches.services._resolve_branch_code — same rule (and
    same reason for checking explicitly rather than relying on
    full_clean()): an explicitly-supplied code is never silently
    altered; only an auto-derived one gets deduped."""
    if preferred_code:
        if Warehouse.objects.filter(business=business, code__iexact=preferred_code).exists():
            raise ApplicationError(f"A warehouse with code '{preferred_code}' already exists in this business.")
        return preferred_code

    base = slugify(name).replace("-", "").upper() or "WAREHOUSE"
    candidate = base
    suffix = 2
    while Warehouse.objects.filter(business=business, code__iexact=candidate).exists():
        candidate = f"{base}{suffix}"
        suffix += 1
    return candidate


def _validate_branch(business, branch):
    if branch is None:
        return
    if branch.business_id != business.id:
        raise ApplicationError("The selected branch does not belong to this business.")
    if not branch.is_active:
        raise ApplicationError("Cannot assign a warehouse to an inactive branch.")


class WarehouseService:
    @staticmethod
    @transaction.atomic
    def create_warehouse(*, business, name, branch=None, code=None, make_default=False, **fields):
        _validate_branch(business, branch)
        is_first_warehouse = not Warehouse.objects.filter(business=business).exists()

        warehouse = Warehouse(
            business=business, branch=branch, name=name, code=_resolve_warehouse_code(business, name, code), **fields
        )
        warehouse.full_clean(exclude=["business"])
        warehouse.save()

        if make_default or is_first_warehouse:
            WarehouseService.set_default_warehouse(business=business, warehouse=warehouse)

        logger.info("warehouses.warehouse_created", extra={"warehouse_id": warehouse.pk, "business_id": business.pk})
        return warehouse

    @staticmethod
    @transaction.atomic
    def update_warehouse(*, warehouse, branch=..., **fields):
        if branch is not ...:  # sentinel: distinguishes "not provided" from "explicitly set to None"
            _validate_branch(warehouse.business, branch)
            warehouse.branch = branch
        for field, value in fields.items():
            setattr(warehouse, field, value)
        warehouse.full_clean(exclude=["business"])
        warehouse.save()
        logger.info("warehouses.warehouse_updated", extra={"warehouse_id": warehouse.pk})
        return warehouse

    @staticmethod
    @transaction.atomic
    def set_default_warehouse(*, business, warehouse):
        if warehouse.business_id != business.id:
            raise ApplicationError("This warehouse does not belong to the given business.")
        if not warehouse.is_active:
            raise ApplicationError("Cannot set an inactive warehouse as the default.")

        Warehouse.objects.filter(business=business, is_default=True).exclude(pk=warehouse.pk).update(
            is_default=False
        )
        if not warehouse.is_default:
            warehouse.is_default = True
            warehouse.save(update_fields=["is_default", "updated_at"])
        logger.info(
            "warehouses.default_warehouse_changed", extra={"warehouse_id": warehouse.pk, "business_id": business.pk}
        )
        return warehouse

    @staticmethod
    @transaction.atomic
    def deactivate_warehouse(*, warehouse):
        warehouse.is_active = False
        warehouse.is_default = False
        warehouse.save(update_fields=["is_active", "is_default", "updated_at"])
        logger.info("warehouses.warehouse_deactivated", extra={"warehouse_id": warehouse.pk})
        return warehouse
