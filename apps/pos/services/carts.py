"""
POSCart / POSCartItem service layer (Phase 13 spec sections 13, 25-26).

PRICING IS NEVER RECOMPUTED TWICE: `add_cart_item()`/`update_cart_item()`
call the exact same `apps.sales.services.get_effective_selling_price()`
Phase 12 uses — never a second pricing implementation. The cart only
stores an OPTIONAL override (`unit_price_override`); the effective price
itself is always computed fresh from the current Product/ProductVariant,
matching Sales' own "list_price is whatever's true right now" semantics
until checkout snapshots it for real.

HOLD/RESUME IS A TWO-WAY STATUS FLIP (spec section 25) — the one
lifecycle field in this whole project that legitimately goes back and
forth (`DRAFT` <-> `HELD`), because "resuming" genuinely means "make it
active again", not a one-way progression. `resume_cart()` refuses a
cart that isn't currently `HELD` (never resumes a `CANCELLED`/
`COMPLETED` cart — spec: "resumed cart cannot be resumed twice";
"cancelled held cart cannot be resumed").
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision

from apps.products.models import ProductStatus
from apps.sales.services import calculate_line_totals, get_effective_selling_price

from ..models import POSCart, POSCartItem, POSCartStatus, POSSessionStatus

logger = logging.getLogger("erpfornepal.pos")


def _require_open_session(session):
    if session.status != POSSessionStatus.OPEN:
        raise ApplicationError("Cannot operate on a cart whose session is closed.")


def _require_draft(cart):
    if cart.status != POSCartStatus.DRAFT:
        raise ApplicationError(f"Cannot modify a cart in status '{cart.status}'.")


def _validate_product_variant(tenant, product, variant):
    if product.tenant_id != tenant.id:
        raise ApplicationError("This product does not belong to the current tenant.")
    if variant is not None and variant.product_id != product.id:
        raise ApplicationError("This variant does not belong to the given product.")

    target = variant or product
    is_active = variant.is_effectively_active if variant is not None else product.status == ProductStatus.ACTIVE
    if not is_active:
        raise ApplicationError(f"'{target}' is not currently active and cannot be sold.")


@transaction.atomic
def create_cart(*, tenant, session, customer=None, created_by=None, notes="", idempotency_key=""):
    if idempotency_key:
        existing = POSCart.objects.filter(tenant=tenant, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    _require_open_session(session)
    if customer is not None and customer.tenant_id != tenant.id:
        raise ApplicationError("This customer does not belong to the current tenant.")
    cart = POSCart(
        tenant=tenant, session=session, customer=customer, created_by=created_by, notes=notes, idempotency_key=idempotency_key
    )
    cart.full_clean(exclude=["tenant"])
    cart.save()
    logger.info("pos.cart_created", extra={"cart_id": cart.pk, "session_id": session.pk})
    return cart


@transaction.atomic
def update_cart(*, cart, customer=..., **fields):
    _require_draft(cart)
    if customer is not ...:
        if customer is not None and customer.tenant_id != cart.tenant_id:
            raise ApplicationError("This customer does not belong to the current tenant.")
        cart.customer = customer
    for field, value in fields.items():
        setattr(cart, field, value)
    cart.full_clean(exclude=["tenant"])
    cart.save()
    logger.info("pos.cart_updated", extra={"cart_id": cart.pk})
    return cart


@transaction.atomic
def add_cart_item(*, cart, product, variant=None, quantity, unit_price_override=None, price_override_reason="", price_overridden_by=None, discount_amount=None, notes=""):
    _require_draft(cart)
    _validate_product_variant(cart.tenant, product, variant)
    validate_quantity_precision(quantity, product.unit)

    item = POSCartItem(
        cart=cart,
        product=product,
        variant=variant,
        quantity=quantity,
        unit_price_override=unit_price_override,
        price_override_reason=price_override_reason,
        price_overridden_by=price_overridden_by,
        discount_amount=discount_amount or Decimal("0"),
        notes=notes,
    )
    item.full_clean(exclude=["cart"])
    item.save()
    logger.info("pos.cart_item_added", extra={"cart_id": cart.pk, "item_id": item.pk})
    return item


@transaction.atomic
def update_cart_item(*, item, quantity=..., unit_price_override=..., price_override_reason=..., price_overridden_by=..., discount_amount=..., notes=...):
    _require_draft(item.cart)
    if quantity is not ...:
        item.quantity = quantity
    if unit_price_override is not ...:
        item.unit_price_override = unit_price_override
    if price_override_reason is not ...:
        item.price_override_reason = price_override_reason
    if price_overridden_by is not ...:
        item.price_overridden_by = price_overridden_by
    if discount_amount is not ...:
        item.discount_amount = discount_amount
    if notes is not ...:
        item.notes = notes

    validate_quantity_precision(item.quantity, item.product.unit)
    item.full_clean(exclude=["cart"])
    item.save()
    logger.info("pos.cart_item_updated", extra={"item_id": item.pk})
    return item


@transaction.atomic
def remove_cart_item(*, item):
    _require_draft(item.cart)
    item_id = item.pk
    item.delete()
    logger.info("pos.cart_item_removed", extra={"item_id": item_id})


def effective_unit_price(item):
    if item.unit_price_override is not None:
        return item.unit_price_override
    return get_effective_selling_price(product=item.product, variant=item.variant)


def calculate_cart_totals(*, cart):
    """Read-only preview totals (spec section 23) — reuses Phase 12's
    own `calculate_line_totals()` line-by-line rather than a second
    calculation engine. The AUTHORITATIVE totals are always whatever
    `create_sales_order()`/`calculate_sales_order_totals()` compute at
    checkout time; this is purely for showing the cashier a running
    total before that happens."""
    lines = []
    subtotal = Decimal("0")
    for item in cart.items.select_related("product", "variant").all():
        unit_price = effective_unit_price(item)
        line_subtotal, line_total = calculate_line_totals(
            quantity=item.quantity, unit_price=unit_price, discount_amount=item.discount_amount
        )
        lines.append({"item": item, "unit_price": unit_price, "line_subtotal": line_subtotal, "line_total": line_total})
        subtotal += line_total
    return {"lines": lines, "subtotal": subtotal, "total": subtotal}


@transaction.atomic
def hold_cart(*, cart):
    _require_draft(cart)
    if not cart.items.exists():
        raise ApplicationError("Cannot hold an empty cart.")
    cart.status = POSCartStatus.HELD
    cart.held_at = timezone.now()
    cart.save(update_fields=["status", "held_at", "updated_at"])
    logger.info("pos.cart_held", extra={"cart_id": cart.pk})
    return cart


@transaction.atomic
def resume_cart(*, cart):
    if cart.status != POSCartStatus.HELD:
        raise ApplicationError(f"Cannot resume a cart in status '{cart.status}'.")
    _require_open_session(cart.session)
    cart.status = POSCartStatus.DRAFT
    cart.save(update_fields=["status", "updated_at"])
    logger.info("pos.cart_resumed", extra={"cart_id": cart.pk})
    return cart


@transaction.atomic
def cancel_cart(*, cart):
    if cart.status not in (POSCartStatus.DRAFT, POSCartStatus.HELD):
        raise ApplicationError(f"Cannot cancel a cart in status '{cart.status}'.")
    cart.status = POSCartStatus.CANCELLED
    cart.cancelled_at = timezone.now()
    cart.save(update_fields=["status", "cancelled_at", "updated_at"])
    logger.info("pos.cart_cancelled", extra={"cart_id": cart.pk})
    return cart
