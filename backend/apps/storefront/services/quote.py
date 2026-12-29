"""
What a bag costs, worked out by the server. Prices already include VAT, so
the VAT shown is the part inside them; nothing is ever added on top.
"""

from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings

from apps.products.models import ProductStatus, ProductVariant

from ..meta import money, storefront_meta
from ..models import OnlinePaymentMethod
from . import online_pay
from .catalogue import AVAILABLE_CAP, available_by_variant, axes_of, hidden_reason
from .delivery import delivery_to

PAISA = Decimal("0.01")


def vat_inside(amount):
    rate = Decimal(settings.STOREFRONT_VAT_PERCENT)
    return (amount * rate / (100 + rate)).quantize(PAISA, rounding=ROUND_HALF_UP)


def merge_lines(lines):
    """[{variant_id, quantity}] with repeats added together, in a steady order."""
    wanted = {}
    for line in lines:
        wanted[line["variant_id"]] = wanted.get(line["variant_id"], 0) + line["quantity"]
    return wanted


def find_variants(shop, ids):
    """{public_id: variant} for the pieces this shop's website may sell right now."""
    rows = (
        ProductVariant.objects.filter(public_id__in=ids, product__tenant=shop.tenant, status=ProductStatus.ACTIVE)
        .select_related("product", "product__unit")
        .prefetch_related("attribute_values__attribute", "attribute_values__option")
    )
    return {
        v.public_id: v
        for v in rows
        if hidden_reason(v.product, storefront_meta(v.product.metadata), shop) is None and money(v.effective_selling_price) is not None
    }


def _line(variant_id, quantity, variant, available):
    if variant is None:
        return {
            "variantId": str(variant_id), "slug": None, "name": None, "size": None, "colour": None, "sku": None,
            "quantity": quantity, "price": None, "total": None, "available": 0, "problem": "unavailable",
        }  # fmt: skip
    size, colour = axes_of(variant)
    price = Decimal(money(variant.effective_selling_price))
    left = max(0, int(available))
    return {
        "variantId": str(variant_id),
        "slug": variant.product.slug,
        "name": variant.product.name,
        "size": size.value if size else None,
        "colour": colour.value if colour else None,
        "sku": variant.sku,
        "quantity": quantity,
        "price": str(price),
        "total": str(price * quantity),
        "available": min(left, AVAILABLE_CAP),
        "problem": "out_of_stock" if left == 0 else "not_enough" if left < quantity else None,
    }


def payment_methods(shop, zone, goods):
    """Every area can be ordered to: where the shop takes no cash at the door, the
    shopper pays first, by QR or, without one, however the shop says when it calls.
    `payNow` is what they pay by QR before the order counts, `payLater` the rest.
    eSewa is listed so the site can say it is coming."""
    cod = bool(zone and zone["cod"])
    by_qr = online_pay.ready(shop)
    fee = Decimal(zone["fee"]) if zone else PAISA * 0
    first = fee if by_qr and shop.asks_delivery_first else PAISA * 0
    qr = [{"code": OnlinePaymentMethod.FONEPAY, "available": bool(zone), "comingSoon": False, "payNow": str(goods + fee), "payLater": "0.00"}]
    return [
        {"code": OnlinePaymentMethod.COD, "available": cod, "comingSoon": False, "payNow": str(first), "payLater": str(goods + fee - first)},
        *(qr if by_qr else []),
        {"code": OnlinePaymentMethod.ADVANCE, "available": bool(zone) and not cod and not by_qr, "comingSoon": False, "payNow": "0.00", "payLater": str(goods + fee)},
        {"code": OnlinePaymentMethod.ESEWA, "available": False, "comingSoon": True, "payNow": "0.00", "payLater": "0.00"},
    ]


def quote(shop, *, lines, branch=""):
    """`branch` is the courier's, for the area the shopper chose: it decides the fee and how it is paid."""
    wanted = merge_lines(lines)
    variants = find_variants(shop, wanted)
    available = available_by_variant(shop, [v.id for v in variants.values()])
    rows = [_line(i, n, variants.get(i), available.get(variants[i].id, 0) if i in variants else 0) for i, n in wanted.items()]

    zone = delivery_to(shop, branch)
    goods = sum((Decimal(r["total"]) for r in rows if r["total"]), Decimal("0.00"))
    fee = Decimal(zone["fee"]) if zone else None

    if not shop.ecommerce.enabled:
        problem = "checkout_closed"
    elif any(r["problem"] for r in rows):
        problem = "check_lines"
    elif zone is None:
        problem = "choose_area"
    else:
        problem = None

    return {
        "currency": shop.tenant.currency,
        "lines": rows,
        "subtotal": str(goods),
        "delivery": zone,
        "total": str(goods + fee) if fee is not None else None,
        "vatIncluded": str(vat_inside(goods)) if shop.tax.tax_enabled else None,
        "paymentMethods": payment_methods(shop, zone, goods),
        "canOrder": problem is None,
        "problem": problem,
    }
