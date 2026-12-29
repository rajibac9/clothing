"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.pos.views.resolvers exactly.
"""

from django.db.models import Q
from django.shortcuts import get_object_or_404

from apps.sales.models import SalesOrder
from common.exceptions.exceptions import ApplicationError

from .models import PaymentMethod, PaymentMethodType, PaymentProvider, PaymentTransaction


def resolve_sales_order(tenant, sales_order_id):
    return get_object_or_404(SalesOrder.objects.for_tenant(tenant), public_id=sales_order_id)


def resolve_payment_method(tenant, payment_method_id):
    return get_object_or_404(
        PaymentMethod.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant)),
        public_id=payment_method_id,
    )


def resolve_provider(tenant, provider_id):
    if not provider_id:
        return None
    return get_object_or_404(PaymentProvider.objects.for_tenant(tenant), public_id=provider_id)


def resolve_transaction(tenant, transaction_id):
    return get_object_or_404(PaymentTransaction.objects.for_tenant(tenant), public_id=transaction_id)


# tender_type (apps.pos.models.choices.TenderType) -> PaymentMethod.code.
# Lives here, not in apps.pos, because PaymentMethod's code catalog is
# this app's own concern (Development Rule: pos orchestrates payments'
# services, never reimplements payments' own knowledge).
_TENDER_TYPE_TO_METHOD_CODE = {
    "cash": "CASH",
    "card": "CARD",
    "digital": "DIGITAL_WALLET",
    "other": "OTHER",
}

# A card machine or a printed QR code on the counter: nobody but the cashier
# sees that it was paid, so there is no gateway to ask. Kept apart from the
# methods that go through one.
_AT_THE_COUNTER = {
    "CARD": ("COUNTER_CARD", "Card machine", PaymentMethodType.CARD),
    "DIGITAL_WALLET": ("COUNTER_QR", "QR at the counter", PaymentMethodType.DIGITAL_WALLET),
}


def resolve_payment_method_for_tender_type(tenant, tender_type):
    """Backward-compat bridge for `checkout_pos_cart()`'s legacy
    single-tender path (Phase 13's `POSCart.tender_type` — a label only,
    predating Phase 14's real `PaymentMethod` catalog). Prefers a
    tenant-custom method over the system default of the same code, the
    same override precedence `PaymentMethod`'s own tenant-nullable split
    is designed for."""
    code = _TENDER_TYPE_TO_METHOD_CODE.get(tender_type, "OTHER")
    method = PaymentMethod.objects.filter(tenant=tenant, code=code, is_active=True).first()
    if method is not None:
        return method
    method = PaymentMethod.objects.filter(tenant__isnull=True, code=code, is_active=True).first()
    if method is None:
        raise ApplicationError(f"No active payment method found for tender type '{tender_type}' (code '{code}').")
    if method.requires_provider and code in _AT_THE_COUNTER:
        own_code, name, method_type = _AT_THE_COUNTER[code]
        method, _ = PaymentMethod.objects.get_or_create(
            tenant=None, code=own_code, defaults={"name": name, "method_type": method_type, "is_system": True, "requires_provider": False}
        )
    return method
