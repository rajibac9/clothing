"""
SalesOrderLine service layer (Phase 12 spec sections 11-18, 58). Lines
may only be added/changed/removed while the SalesOrder is DRAFT (spec
section 32's Purchasing precedent, applied identically here) — enforced
here, once.

PRICE OVERRIDE: `unit_price`, when explicitly given and different from
the computed `list_price`, is treated as an override. Whether the
CALLER is authorized to do that is a permission check performed by the
VIEW (`sales.order.override_price` — see apps/sales/views/sales_order.py),
never here; this service only records the override once it has already
been allowed through, requiring a non-blank `price_override_reason` to
go with it (spec section 18's "record ... override_reason").
"""

import logging
from decimal import Decimal

from django.db import transaction

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision

from ..models import SalesOrderLine, SalesOrderStatus
from .calculations import calculate_line_totals, calculate_sales_order_totals
from .pricing import get_effective_selling_price

logger = logging.getLogger("erpfornepal.sales")


def _require_editable(sales_order):
    if sales_order.status != SalesOrderStatus.DRAFT:
        raise ApplicationError(f"Lines cannot be changed while the sales order is '{sales_order.status}'.")


def validate_product_variant(*, tenant, product, variant):
    if product.tenant_id != tenant.id:
        raise ApplicationError("This product does not belong to the current tenant.")
    if variant is not None and variant.product_id != product.id:
        raise ApplicationError("This variant does not belong to the given product.")


@transaction.atomic
def add_sales_order_line(
    *,
    sales_order,
    product,
    variant=None,
    quantity,
    unit_price=None,
    price_override_reason="",
    price_overridden_by=None,
    discount_amount=Decimal("0"),
    tax_amount=Decimal("0"),
    notes="",
):
    _require_editable(sales_order)
    validate_product_variant(tenant=sales_order.tenant, product=product, variant=variant)
    validate_quantity_precision(quantity, product.unit)

    list_price = get_effective_selling_price(product=product, variant=variant)
    final_price = unit_price if unit_price is not None else list_price
    if final_price != list_price and not price_override_reason:
        raise ApplicationError("price_override_reason is required when overriding the list price.")

    line_subtotal, line_total = calculate_line_totals(
        quantity=quantity, unit_price=final_price, discount_amount=discount_amount, tax_amount=tax_amount
    )

    target = variant or product
    line = SalesOrderLine(
        sales_order=sales_order,
        product=product,
        variant=variant,
        unit=product.unit,
        sku_snapshot=target.sku,
        barcode_snapshot=target.barcode,
        product_name_snapshot=product.name,
        quantity=quantity,
        list_price=list_price,
        unit_price=final_price,
        price_override_reason=price_override_reason if final_price != list_price else "",
        price_overridden_by=price_overridden_by if final_price != list_price else None,
        discount_amount=discount_amount,
        tax_amount=tax_amount,
        line_subtotal=line_subtotal,
        line_total=line_total,
        notes=notes,
    )
    line.full_clean(exclude=["sales_order"])
    line.save()

    calculate_sales_order_totals(sales_order=sales_order)
    logger.info("sales.so_line_added", extra={"line_id": line.pk, "sales_order_id": sales_order.pk})
    return line


@transaction.atomic
def update_sales_order_line(
    *, line, quantity=..., unit_price=..., price_override_reason=..., price_overridden_by=..., discount_amount=..., tax_amount=..., notes=...
):
    sales_order = line.sales_order
    _require_editable(sales_order)

    if quantity is not ...:
        line.quantity = quantity
    if unit_price is not ...:
        if unit_price != line.list_price:
            reason = price_override_reason if price_override_reason is not ... else line.price_override_reason
            if not reason:
                raise ApplicationError("price_override_reason is required when overriding the list price.")
            line.price_override_reason = reason
            line.price_overridden_by = price_overridden_by if price_overridden_by is not ... else line.price_overridden_by
        else:
            line.price_override_reason = ""
            line.price_overridden_by = None
        line.unit_price = unit_price
    if discount_amount is not ...:
        line.discount_amount = discount_amount
    if tax_amount is not ...:
        line.tax_amount = tax_amount
    if notes is not ...:
        line.notes = notes

    validate_quantity_precision(line.quantity, line.product.unit)
    line.line_subtotal, line.line_total = calculate_line_totals(
        quantity=line.quantity, unit_price=line.unit_price, discount_amount=line.discount_amount, tax_amount=line.tax_amount
    )
    line.full_clean(exclude=["sales_order"])
    line.save()

    calculate_sales_order_totals(sales_order=sales_order)
    logger.info("sales.so_line_updated", extra={"line_id": line.pk})
    return line


@transaction.atomic
def remove_sales_order_line(*, line):
    sales_order = line.sales_order
    _require_editable(sales_order)
    line_id = line.pk
    line.delete()
    calculate_sales_order_totals(sales_order=sales_order)
    logger.info("sales.so_line_removed", extra={"line_id": line_id, "sales_order_id": sales_order.pk})
