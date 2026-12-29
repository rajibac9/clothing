"""
Read-only product lookup for POS scanning/search (Phase 13 spec
sections 14-15). Never mutates anything — a barcode scan or search must
not, as a side effect, create an `InventoryBalance` row the way
`get_or_create_balance()` would (that function is for actual stock-
changing operations); this queries `InventoryBalance` directly and
treats a missing row as zero stock everywhere.

Cost fields (`cost_price`) are never included in the result at all —
not stripped by a permission check, simply never selected — matching
spec section 14's "do not expose sensitive cost price... to cashier
APIs unless explicitly authorized" the same way `apps.sales`'s own
serializers never surface it either.
"""

from decimal import Decimal

from django.db.models import Count, Q

from apps.inventory.models import InventoryBalance
from apps.products.models import Product, ProductStatus, ProductVariant
from apps.sales.services import get_effective_selling_price


def _balance_for(warehouse, product, variant):
    if warehouse is None:
        return None
    return InventoryBalance.objects.filter(warehouse=warehouse, item__product=product, item__variant=variant).first()


def _options_of(variant):
    """"M / Navy", from rows that are already loaded (`display_name` asks
    the database again for every variant)."""
    values = sorted(variant.attribute_values.all(), key=lambda value: value.attribute.name)
    return " / ".join(value.option.value for value in values)


def _result(*, product, variant, balance):
    target = variant or product
    options = _options_of(variant) if variant else ""
    return {
        "product_id": product.public_id,
        "variant_id": variant.public_id if variant else None,
        "product_name": product.name,
        "display_name": f"{product.name} - {options}" if options else product.name,
        "options": options,
        "sku": target.sku,
        "barcode": target.barcode,
        "unit_price": get_effective_selling_price(product=product, variant=variant),
        "unit_code": product.unit.code if product.unit_id else None,
        "is_active": (variant.is_effectively_active if variant else product.status == ProductStatus.ACTIVE),
        "on_hand_quantity": balance.on_hand_quantity if balance else Decimal("0"),
        "available_quantity": balance.available_quantity if balance else Decimal("0"),
        "image_url": (product.primary_image.resolved_url or None) if product.primary_image else None,
    }


def lookup_product_by_barcode(*, tenant, barcode, warehouse=None):
    """Product barcodes are checked first, then variant barcodes (spec
    section 14) — an exact, case-sensitive match, since barcodes are
    whitespace-trimmed-only strings that must preserve leading zeros
    (Phase 06/07's own normalization already guarantees this on write;
    a plain `=` comparison here never reformats what the client sent)."""
    product = Product.objects.for_tenant(tenant).filter(barcode=barcode).exclude(barcode="").first()
    if product is not None:
        return _result(product=product, variant=None, balance=_balance_for(warehouse, product, None))

    variant = (
        ProductVariant.objects.for_tenant(tenant)
        .select_related("product")
        .filter(barcode=barcode)
        .exclude(barcode="")
        .first()
    )
    if variant is not None:
        return _result(product=variant.product, variant=variant, balance=_balance_for(warehouse, variant.product, variant))

    return None


def search_pos_products(*, tenant, query="", warehouse=None, limit=25):
    """Barcode/SKU/name search across both Product and ProductVariant
    (spec section 15) — inactive/archived items excluded outright, never
    returned then filtered client-side. A product that HAS variants is
    only ever surfaced through its variants (each is its own sellable
    line, per Phase 07) — excluded here via an annotated variant count,
    not a `.exists()` check per row (avoids an N+1).

    Without a query it is what the counter shows before anybody types:
    the shop's pieces by name. `limit` counts products, never sizes, so
    that a shirt is not cut off after its third size."""
    products = list(
        Product.objects.for_tenant(tenant)
        .filter(status=ProductStatus.ACTIVE)
        .annotate(variant_count=Count("variants"))
        .filter(variant_count=0)
        .filter(Q(sku__icontains=query) | Q(barcode__icontains=query) | Q(name__icontains=query))
        .select_related("unit")
        .prefetch_related("images__file")
        .order_by("name", "id")[:limit]
    )
    matching = (
        ProductVariant.objects.for_tenant(tenant)
        .filter(status=ProductStatus.ACTIVE, product__status=ProductStatus.ACTIVE)
        .filter(Q(sku__icontains=query) | Q(barcode__icontains=query) | Q(product__name__icontains=query))
    )
    styles = list(
        Product.objects.for_tenant(tenant)
        .filter(id__in=matching.values("product_id"))
        .order_by("name", "id")
        .values_list("id", flat=True)[:limit]
    )
    variants = list(
        matching.filter(product_id__in=styles)
        .select_related("product", "product__unit")
        .prefetch_related("product__images__file", "attribute_values__option", "attribute_values__attribute")
        .order_by("product__name", "product_id", "id")
    )

    # One question for all of them, not one per row.
    balances = {}
    if warehouse is not None:
        ids = [p.id for p in products] + styles
        for balance in InventoryBalance.objects.filter(warehouse=warehouse, item__product_id__in=ids).select_related("item"):
            balances[(balance.item.product_id, balance.item.variant_id)] = balance

    pieces = [(p, None) for p in products] + [(v.product, v) for v in variants]
    pieces.sort(key=lambda piece: (piece[0].name.lower(), piece[0].id))
    shown = list(dict.fromkeys(product.id for product, _ in pieces))[:limit]
    return [
        _result(product=product, variant=variant, balance=balances.get((product.id, variant.id if variant else None)))
        for product, variant in pieces
        if product.id in shown
    ]
