"""
SupplierProduct service layer (Phase 09 spec sections 12-23, 40-42).
This is the one place a supplier-product relationship is created or
changed — never a bare `SupplierProduct.objects.create()` from a view.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision

from ..models import SupplierProduct

logger = logging.getLogger("erpfornepal.suppliers")


def _validate_relationship(*, tenant, supplier, product, variant):
    """Tenant isolation across the two independent chains this model
    spans (spec section 24) — checked explicitly, never assumed from
    either FK alone (Development Rule 31)."""
    if supplier.tenant_id != tenant.id:
        raise ApplicationError("This supplier does not belong to the current tenant.")
    if product.tenant_id != tenant.id:
        raise ApplicationError("This product does not belong to the current tenant.")
    if variant is not None and variant.product_id != product.id:
        raise ApplicationError("This variant does not belong to the given product.")


def _check_unique(*, supplier, product, variant, exclude_pk=None):
    """Explicit pre-check ahead of the DB constraint (Development Rule
    22's reasoning applied here too, defensively, even though these
    particular constraints use plain fields rather than a Lower(...)
    expression) — a real duplicate becomes a clean 400 rather than
    depending on partial-unique-constraint validation subtleties."""
    qs = SupplierProduct.objects.filter(supplier=supplier, product=product, variant=variant)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        target = variant or product
        raise ApplicationError(f"A supplier-product relationship for {target} with this supplier already exists.")


def _validate_quantities(*, product, minimum_order_quantity, order_multiple, lead_time_days=...):
    """Explicit positivity/non-negativity pre-checks ahead of the
    model's own MinValueValidators (spec sections 19-21, 40-41) — the
    same reasoning as every other explicit-check in this project
    (Development Rule 22): `full_clean()` raises Django's own
    ValidationError, which only becomes a clean 400 through the DRF/
    HTTP exception handler. A direct Python caller — including this
    app's own service-level tests — needs to see ApplicationError
    directly, not depend on which layer happens to be calling in.
    """
    if minimum_order_quantity is not None and minimum_order_quantity <= 0:
        raise ApplicationError("minimum_order_quantity must be greater than zero when supplied.")
    if order_multiple is not None and order_multiple <= 0:
        raise ApplicationError("order_multiple must be greater than zero when supplied.")
    if lead_time_days is not ... and lead_time_days is not None and lead_time_days < 0:
        raise ApplicationError("lead_time_days must be zero or greater.")

    unit = product.unit
    validate_quantity_precision(minimum_order_quantity, unit)
    validate_quantity_precision(order_multiple, unit)


class SupplierProductService:
    @staticmethod
    @transaction.atomic
    def create_supplier_product(*, tenant, supplier, product, variant=None, is_preferred=False, **fields):
        _validate_relationship(tenant=tenant, supplier=supplier, product=product, variant=variant)
        _check_unique(supplier=supplier, product=product, variant=variant)
        _validate_quantities(
            product=product,
            minimum_order_quantity=fields.get("minimum_order_quantity"),
            order_multiple=fields.get("order_multiple"),
            lead_time_days=fields.get("lead_time_days"),
        )

        supplier_product = SupplierProduct(tenant=tenant, supplier=supplier, product=product, variant=variant, **fields)
        supplier_product.full_clean(exclude=["tenant"])
        supplier_product.save()

        if is_preferred:
            SupplierProductService.set_preferred_supplier(supplier_product=supplier_product)

        logger.info(
            "suppliers.supplier_product_created",
            extra={"supplier_product_id": supplier_product.pk, "supplier_id": supplier.pk},
        )
        return supplier_product

    @staticmethod
    @transaction.atomic
    def update_supplier_product(*, supplier_product, **fields):
        promote = fields.pop("is_preferred", None)

        moq = fields.get("minimum_order_quantity", supplier_product.minimum_order_quantity)
        multiple = fields.get("order_multiple", supplier_product.order_multiple)
        lead_time = fields.get("lead_time_days", supplier_product.lead_time_days)
        _validate_quantities(
            product=supplier_product.product, minimum_order_quantity=moq, order_multiple=multiple, lead_time_days=lead_time
        )

        for field, value in fields.items():
            setattr(supplier_product, field, value)
        supplier_product.full_clean(exclude=["tenant"])
        supplier_product.save()

        if promote:
            supplier_product = SupplierProductService.set_preferred_supplier(supplier_product=supplier_product)

        logger.info("suppliers.supplier_product_updated", extra={"supplier_product_id": supplier_product.pk})
        return supplier_product

    @staticmethod
    @transaction.atomic
    def set_preferred_supplier(*, supplier_product):
        """Atomic clear-then-set (spec sections 22, 46) — exactly the
        Warehouse/Branch default-switching pattern, scoped to the
        specific sellable item (product XOR variant) this relationship
        targets, never the whole supplier."""
        if not supplier_product.is_active:
            raise ApplicationError("An inactive supplier-product relationship cannot be made preferred.")

        sibling_filter = {"variant": supplier_product.variant} if supplier_product.variant_id else {
            "product": supplier_product.product,
            "variant__isnull": True,
        }
        SupplierProduct.objects.filter(is_preferred=True, **sibling_filter).exclude(pk=supplier_product.pk).update(
            is_preferred=False
        )
        if not supplier_product.is_preferred:
            supplier_product.is_preferred = True
            supplier_product.save(update_fields=["is_preferred"])
        logger.info(
            "suppliers.preferred_supplier_changed",
            extra={"supplier_product_id": supplier_product.pk, "supplier_id": supplier_product.supplier_id},
        )
        return supplier_product

    @staticmethod
    @transaction.atomic
    def deactivate_supplier_product(*, supplier_product):
        supplier_product.is_active = False
        supplier_product.is_preferred = False
        supplier_product.save(update_fields=["is_active", "is_preferred"])
        logger.info("suppliers.supplier_product_deactivated", extra={"supplier_product_id": supplier_product.pk})
        return supplier_product

    @staticmethod
    @transaction.atomic
    def activate_supplier_product(*, supplier_product):
        supplier_product.is_active = True
        supplier_product.save(update_fields=["is_active"])
        logger.info("suppliers.supplier_product_activated", extra={"supplier_product_id": supplier_product.pk})
        return supplier_product
