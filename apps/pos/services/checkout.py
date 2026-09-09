"""
The one central checkout service (Phase 13 spec sections 12, 27, 39) —
the ONLY place a POS sale becomes a real `SalesOrder`. This is a thin
ORCHESTRATION layer over Phase 12's own services, in the exact order
Phase 12 already defines: create -> confirm (reserves stock,
all-or-nothing) -> fulfill -> post (the one moment Phase 08's
`sell_stock()` actually runs). Nothing here computes a price, a
discount, a tax, or a total, and nothing here touches
`InventoryBalance`/`StockMovement` — every one of those already belongs
to Phase 07/08/12 and stays there.

A POS checkout auto-fulfills IMMEDIATELY and IN FULL (unlike a general
SalesOrder, which may stay `CONFIRMED` for a while before shipping) —
walking up to a register and paying means walking out with the goods
right now. This is the one POS-specific business decision this service
makes; everything else is delegation.

IDEMPOTENCY (spec section 29): no separate key is needed for checkout
itself — `POSCart` already has its own optional `idempotency_key`
(checked at cart CREATION, mirroring `GoodsReceipt`/`SalesFulfillment`),
and checkout's own one-way `DRAFT -> COMPLETED` transition, guarded by
`select_for_update()`, means a retried checkout call on the SAME cart
either blocks behind the first request's transaction and then sees
`COMPLETED` (clean rejection), or genuinely runs once. No cart is ever
checked out twice.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.sales.services import confirm_sales_order, create_sales_fulfillment, create_sales_order, post_sales_fulfillment

from ..models import POSCart, POSCartStatus, POSSession, POSSessionStatus

logger = logging.getLogger("erpfornepal.pos")


@transaction.atomic
def checkout_pos_cart(*, cart, actor):
    cart = POSCart.objects.select_for_update().get(pk=cart.pk)
    if cart.status != POSCartStatus.DRAFT:
        raise ApplicationError(f"Cannot check out a cart in status '{cart.status}'.")

    items = list(cart.items.select_related("product", "variant").all())
    if not items:
        raise ApplicationError("Cannot check out an empty cart.")

    session = POSSession.objects.select_for_update().get(pk=cart.session_id)
    if session.status != POSSessionStatus.OPEN:
        raise ApplicationError("Cannot check out a cart whose session is closed.")

    register = session.register
    if not register.is_active:
        raise ApplicationError("Cannot check out on an inactive register.")

    tenant = cart.tenant
    lines = [
        {
            "product": item.product,
            "variant": item.variant,
            "quantity": item.quantity,
            "unit_price": item.unit_price_override,
            "price_override_reason": item.price_override_reason,
            "price_overridden_by": item.price_overridden_by,
            "discount_amount": item.discount_amount,
        }
        for item in items
    ]

    sales_order = create_sales_order(
        tenant=tenant,
        warehouse=register.warehouse,
        branch=register.branch,
        customer=cart.customer,
        created_by=actor,
        currency=tenant.currency,
        customer_reference=str(cart.public_id),
        lines=lines,
    )
    sales_order = confirm_sales_order(sales_order=sales_order, confirmed_by=actor)

    fulfillment_lines = [{"sales_order_line": line, "quantity": line.quantity} for line in sales_order.lines.all()]
    fulfillment = create_sales_fulfillment(
        tenant=tenant, sales_order=sales_order, warehouse=register.warehouse, fulfilled_by=actor, lines=fulfillment_lines
    )
    fulfillment = post_sales_fulfillment(fulfillment=fulfillment, posted_by=actor)
    # post_sales_fulfillment() re-fetches its own SalesOrder row
    # internally to lock and update it (see that function's docstring),
    # so THIS `sales_order` reference is now stale — it still shows
    # CONFIRMED even though the row itself has moved to
    # PARTIALLY_FULFILLED/FULFILLED. Refresh before returning it.
    sales_order.refresh_from_db()

    cart.status = POSCartStatus.COMPLETED
    cart.sales_order = sales_order
    cart.completed_at = timezone.now()
    cart.save(update_fields=["status", "sales_order", "completed_at", "updated_at"])

    logger.info(
        "pos.cart_checked_out",
        extra={"cart_id": cart.pk, "sales_order_id": sales_order.pk, "fulfillment_id": fulfillment.pk},
    )
    return cart, sales_order, fulfillment
