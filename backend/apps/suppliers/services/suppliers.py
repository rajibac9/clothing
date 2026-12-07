"""
Supplier service layer (Phase 09 spec sections 4-7, 36).

DELETE-as-archive convention (matching Role/Branch/Warehouse/Category/
Brand/Unit/Attribute/Product/ProductVariant — every prior phase's
lifecycle-bearing resource): `archive_supplier()` is what a DELETE
request actually calls, uniformly, regardless of whether the supplier
has any historical SupplierProduct relationships. Spec section 36's
"if supplier has historical relationships... should preserve" is
honored by never hard-deleting a supplier at all, the simpler and more
consistent rule this project has applied throughout rather than a
conditional "hard-delete only if unreferenced" special case.
"""

import logging
import re

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import Supplier, SupplierStatus

logger = logging.getLogger("erpfornepal.suppliers")

# ARCHIVED is terminal, matching Product's own VALID_STATUS_TRANSITIONS
# shape exactly (Phase 06 precedent) — nothing returns from ARCHIVED,
# and SUSPENDED is reachable from/back-to ACTIVE or INACTIVE freely
# (spec section 7 describes it as "temporarily blocked", implying it's
# always meant to be reversible).
VALID_STATUS_TRANSITIONS = {
    SupplierStatus.ACTIVE: {SupplierStatus.INACTIVE, SupplierStatus.SUSPENDED, SupplierStatus.ARCHIVED},
    SupplierStatus.INACTIVE: {SupplierStatus.ACTIVE, SupplierStatus.SUSPENDED, SupplierStatus.ARCHIVED},
    SupplierStatus.SUSPENDED: {SupplierStatus.ACTIVE, SupplierStatus.INACTIVE, SupplierStatus.ARCHIVED},
    SupplierStatus.ARCHIVED: set(),
}

_CODE_PATTERN = re.compile(r"^SUP-(\d+)$")


def _resolve_supplier_code(tenant, preferred_code=None):
    """Mirrors apps.branches.services._resolve_branch_code's split: an
    explicitly client-supplied code is never silently altered — a real
    duplicate is rejected outright (Development Rule 22). An
    auto-derived code is sequential per tenant (spec section 5's own
    example: SUP-0001, SUP-0002, ...), never reused even if an earlier
    number's supplier is later archived."""
    if preferred_code:
        if Supplier.objects.filter(tenant=tenant, code__iexact=preferred_code).exists():
            raise ApplicationError(f"A supplier with code '{preferred_code}' already exists in this tenant.")
        return preferred_code

    highest = 0
    for code in Supplier.objects.filter(tenant=tenant).values_list("code", flat=True):
        match = _CODE_PATTERN.match(code)
        if match:
            highest = max(highest, int(match.group(1)))
    return f"SUP-{highest + 1:04d}"


class SupplierService:
    @staticmethod
    @transaction.atomic
    def create_supplier(*, tenant, name, code=None, **fields):
        supplier = Supplier(tenant=tenant, name=name, code=_resolve_supplier_code(tenant, code), **fields)
        supplier.full_clean(exclude=["tenant"])
        supplier.save()
        logger.info("suppliers.supplier_created", extra={"supplier_id": supplier.pk, "tenant_id": tenant.pk})
        return supplier

    @staticmethod
    @transaction.atomic
    def update_supplier(*, supplier, code=..., **fields):
        if code is not ...:
            if Supplier.objects.filter(tenant=supplier.tenant, code__iexact=code).exclude(pk=supplier.pk).exists():
                raise ApplicationError(f"A supplier with code '{code}' already exists in this tenant.")
            supplier.code = code

        for field, value in fields.items():
            setattr(supplier, field, value)

        supplier.full_clean(exclude=["tenant"])
        supplier.save()
        logger.info("suppliers.supplier_updated", extra={"supplier_id": supplier.pk})
        return supplier

    @staticmethod
    @transaction.atomic
    def transition_status(*, supplier, new_status):
        allowed = VALID_STATUS_TRANSITIONS.get(supplier.status, set())
        if new_status not in allowed:
            raise ApplicationError(f"Cannot move a supplier from '{supplier.status}' to '{new_status}'.")
        supplier.status = new_status
        supplier.save(update_fields=["status", "updated_at"])
        logger.info("suppliers.supplier_status_changed", extra={"supplier_id": supplier.pk, "status": new_status})
        return supplier

    @staticmethod
    def activate_supplier(*, supplier):
        return SupplierService.transition_status(supplier=supplier, new_status=SupplierStatus.ACTIVE)

    @staticmethod
    def deactivate_supplier(*, supplier):
        return SupplierService.transition_status(supplier=supplier, new_status=SupplierStatus.INACTIVE)

    @staticmethod
    def suspend_supplier(*, supplier):
        return SupplierService.transition_status(supplier=supplier, new_status=SupplierStatus.SUSPENDED)

    @staticmethod
    def archive_supplier(*, supplier):
        return SupplierService.transition_status(supplier=supplier, new_status=SupplierStatus.ARCHIVED)
