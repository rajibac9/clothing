"""
PurchaseOrderLine service layer (Phase 10 spec sections 8-13, 40-41).
Lines may only be added/changed/removed while the PurchaseOrder is
DRAFT (spec section 32) — enforced here, once, rather than re-checked
by every caller.
"""

import logging
from decimal import Decimal

from django.db import transaction

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision

from ..models import PurchaseOrderLine, PurchaseOrderStatus
from .calculations import calculate_line_totals, calculate_purchase_order_totals

logger = logging.getLogger("erpfornepal.purchasing")


def _require_editable(purchase_order):
    if purchase_order.status not in PurchaseOrderStatus.editable_statuses():
        raise ApplicationError(f"Lines cannot be changed while the purchase order is '{purchase_order.status}'.")


def validate_product_variant(*, tenant, product, variant):
    if product.tenant_id != tenant.id:
        raise ApplicationError("This product does not belong to the current tenant.")
    if variant is not None and variant.product_id != product.id:
        raise ApplicationError("This variant does not belong to the given product.")


def validate_supplier_product(*, supplier, product, variant, supplier_product):
    """Spec section 10: a PO line's SupplierProduct must belong to the
    SAME supplier as the PO, and the same product/variant as the line —
    never trusted from the client without this cross-check."""
    if supplier_product.supplier_id != supplier.id:
        raise ApplicationError("This supplier-product relationship does not belong to the selected supplier.")
    if supplier_product.product_id != product.id:
        raise ApplicationError("This supplier-product relationship does not belong to the given product.")
    if (supplier_product.variant_id or None) != (variant.id if variant else None):
        raise ApplicationError("This supplier-product relationship does not match the given variant.")


def validate_order_quantity(*, supplier_product, quantity):
    """MOQ/order-multiple enforcement (spec sections 12-13). Absent on
    the SupplierProduct means no restriction at all — never a silent
    default."""
    if supplier_product is None:
        return
    if supplier_product.minimum_order_quantity and quantity < supplier_product.minimum_order_quantity:
        raise ApplicationError(
            f"Quantity {quantity} is below the minimum order quantity of {supplier_product.minimum_order_quantity}."
        )
    if supplier_product.order_multiple and quantity % supplier_product.order_multiple != 0:
        raise ApplicationError(f"Quantity {quantity} must be a multiple of {supplier_product.order_multiple}.")


@transaction.atomic
def add_purchase_order_line(
    *,
    purchase_order,
    product,
    variant=None,
    supplier_product=None,
    quantity,
    unit_cost=None,
    discount_amount=Decimal("0"),
    tax_amount=Decimal("0"),
    expected_delivery_date=None,
    description="",
    notes="",
):
    _require_editable(purchase_order)
    validate_product_variant(tenant=purchase_order.tenant, product=product, variant=variant)

    supplier_sku = ""
    if supplier_product is not None:
        validate_supplier_product(
            supplier=purchase_order.supplier, product=product, variant=variant, supplier_product=supplier_product
        )
        supplier_sku = supplier_product.supplier_sku
        if unit_cost is None:
            unit_cost = supplier_product.unit_cost
        validate_order_quantity(supplier_product=supplier_product, quantity=quantity)

    if unit_cost is None:
        raise ApplicationError(
            "unit_cost is required — either supply it directly or reference a supplier_product with a quoted cost."
        )
    validate_quantity_precision(quantity, product.unit)

    line_subtotal, line_total = calculate_line_totals(
        quantity=quantity, unit_cost=unit_cost, discount_amount=discount_amount, tax_amount=tax_amount
    )

    line = PurchaseOrderLine(
        purchase_order=purchase_order,
        product=product,
        variant=variant,
        supplier_product=supplier_product,
        description=description,
        supplier_sku=supplier_sku,
        quantity=quantity,
        unit_cost=unit_cost,
        discount_amount=discount_amount,
        tax_amount=tax_amount,
        line_subtotal=line_subtotal,
        line_total=line_total,
        expected_delivery_date=expected_delivery_date,
        notes=notes,
    )
    line.full_clean(exclude=["purchase_order"])
    line.save()

    calculate_purchase_order_totals(purchase_order=purchase_order)
    logger.info("purchasing.po_line_added", extra={"line_id": line.pk, "purchase_order_id": purchase_order.pk})
    return line


@transaction.atomic
def update_purchase_order_line(
    *, line, quantity=..., unit_cost=..., discount_amount=..., tax_amount=..., expected_delivery_date=..., description=..., notes=...
):
    purchase_order = line.purchase_order
    _require_editable(purchase_order)

    if quantity is not ...:
        line.quantity = quantity
    if unit_cost is not ...:
        line.unit_cost = unit_cost
    if discount_amount is not ...:
        line.discount_amount = discount_amount
    if tax_amount is not ...:
        line.tax_amount = tax_amount
    if expected_delivery_date is not ...:
        line.expected_delivery_date = expected_delivery_date
    if description is not ...:
        line.description = description
    if notes is not ...:
        line.notes = notes

    if line.supplier_product_id:
        validate_order_quantity(supplier_product=line.supplier_product, quantity=line.quantity)
    validate_quantity_precision(line.quantity, line.product.unit)

    line.line_subtotal, line.line_total = calculate_line_totals(
        quantity=line.quantity, unit_cost=line.unit_cost, discount_amount=line.discount_amount, tax_amount=line.tax_amount
    )
    line.full_clean(exclude=["purchase_order"])
    line.save()

    calculate_purchase_order_totals(purchase_order=purchase_order)
    logger.info("purchasing.po_line_updated", extra={"line_id": line.pk})
    return line


@transaction.atomic
def remove_purchase_order_line(*, line):
    purchase_order = line.purchase_order
    _require_editable(purchase_order)
    line_id = line.pk
    line.delete()
    calculate_purchase_order_totals(purchase_order=purchase_order)
    logger.info("purchasing.po_line_removed", extra={"line_id": line_id, "purchase_order_id": purchase_order.pk})
