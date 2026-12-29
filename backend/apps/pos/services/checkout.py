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

PAYMENT INTEGRATION (Phase 14 spec section 27): checkout now also
creates the order's `Payment` and settles it via one or more real
`PaymentTransaction`s, on top of everything Phase 13 already did here —
one more orchestration step, per Development Rule 46, never a
reimplementation of Phase 14's own services. `tenders` is optional and
defaults to a SINGLE full-amount tender inferred from the cart's own
`tender_type` label (Phase 13's pre-existing field), so every
Phase 13-era caller that passes no `tenders` at all keeps working
unchanged and still ends up with a real, settled `PaymentTransaction`
instead of Phase 13's old "no amount tracking" label-only tender.
Payment and Fulfillment stay independent state machines (spec section
25) — a `Payment` failing to fully settle does NOT roll back the
fulfillment already posted above; the caller sees exactly how much was
actually paid via `sales_order.payment` and can collect the remainder
through `PaymentViewSet.process` afterwards.

PROMOTION INTEGRATION (Phase 19 spec section 47): `coupon_code` is a
second, equally optional, additive orchestration parameter — the exact
same precedent Phase 14 already set adding `tenders`. It is stored onto
the new `SalesOrder.applied_coupon_code` field (a Phase 19 model
extension, mirroring Phase 15's own `SalesOrderLine.returned_quantity`
addition) and never interpreted here — `confirm_sales_order()` below is
what actually makes the resulting SalesOrder row CONFIRMED, and
`apps.promotions.signals` reacts to exactly that (never edited into this
file), evaluating and applying any eligible promotion — coupon-driven or
automatic — and recomputing this order's totals BEFORE the payment
amount is read a few lines down. No POSPromotion/POSDiscount model was
created (spec section 47's own explicit instruction) — this remains the
one central Promotion Engine, just reached from one more call site.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.payments.resolvers import resolve_payment_method_for_tender_type
from apps.payments.services import get_or_create_payment, process_payment
from apps.sales.models import OrderSource
from apps.sales.services import confirm_sales_order, create_sales_fulfillment, create_sales_order, post_sales_fulfillment

from ..models import POSCart, POSCartStatus, POSSession, POSSessionStatus

logger = logging.getLogger("erpfornepal.pos")


@transaction.atomic
def checkout_pos_cart(*, cart, actor, tenders=None, coupon_code=None, tender_type=None):
    cart = POSCart.objects.select_for_update().get(pk=cart.pk)
    if cart.status != POSCartStatus.DRAFT:
        raise ApplicationError(f"Cannot check out a cart in status '{cart.status}'.")

    # How they paid, said at the moment they pay: the cart itself says cash
    # until somebody tells it otherwise, and the drawer is counted by it.
    if tender_type:
        cart.tender_type = tender_type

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
        source=OrderSource.POS,
        lines=lines,
    )
    if coupon_code:
        sales_order.applied_coupon_code = coupon_code.strip().upper()
        sales_order.save(update_fields=["applied_coupon_code", "updated_at"])
    # Linked to the cart NOW (status/completed_at still follow further
    # below, unchanged) rather than only at the very end — this is what
    # lets apps.promotions.signals tell a POS-originated confirm apart
    # from a plain Sales one (`sales_order.pos_cart.exists()`) the moment
    # `confirm_sales_order()` fires its own save() a line below. Purely a
    # same-transaction reordering: cart.status/completed_at still commit
    # together with everything else exactly as before.
    cart.sales_order = sales_order
    cart.save(update_fields=["sales_order", "updated_at"])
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

    payment = get_or_create_payment(tenant=tenant, sales_order=sales_order, created_by=actor)
    if tenders is None:
        payment_method = resolve_payment_method_for_tender_type(tenant, cart.tender_type)
        tenders = [{"payment_method": payment_method, "amount": sales_order.total_amount}]
    for tender in tenders:
        process_payment(
            payment=payment,
            payment_method=tender["payment_method"],
            amount=tender["amount"],
            amount_tendered=tender.get("amount_tendered"),
            provider=tender.get("provider"),
            created_by=actor,
            idempotency_key=tender.get("idempotency_key", ""),
        )
    # get_or_create_payment()'s `Payment(sales_order=sales_order, ...)`
    # construction cached that FIRST (still-UNPAID) Payment instance onto
    # THIS `sales_order` object's own reverse-o2o accessor — the same
    # stale-reference gotcha `post_sales_fulfillment()` already causes
    # above. process_payment() settled a separately-fetched Payment row,
    # so `sales_order.payment` would otherwise keep returning the stale
    # pre-payment snapshot; refresh to clear that cache.
    sales_order.refresh_from_db()

    cart.status = POSCartStatus.COMPLETED
    cart.sales_order = sales_order
    cart.completed_at = timezone.now()
    cart.save(update_fields=["status", "tender_type", "sales_order", "completed_at", "updated_at"])

    logger.info(
        "pos.cart_checked_out",
        extra={"cart_id": cart.pk, "sales_order_id": sales_order.pk, "fulfillment_id": fulfillment.pk},
    )
    return cart, sales_order, fulfillment
