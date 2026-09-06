"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12; Phase 08 spec section 4/41), reused by every view
in this app that accepts a warehouse/product/variant reference.
"""

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from apps.products.models import Product, ProductVariant
from apps.warehouses.models import Warehouse

from ..services import get_or_create_item


def resolve_warehouse(tenant, warehouse_id):
    return get_object_or_404(Warehouse.objects.for_tenant(tenant), public_id=warehouse_id)


def resolve_product_variant(tenant, product_id=None, variant_id=None):
    """Returns (product, variant) — `variant` is None for a simple
    product reference. A variant_id, when given, is authoritative
    (product_id is redundant and never required alongside it, since
    variant.product already answers "which product")."""
    if variant_id:
        variant = get_object_or_404(ProductVariant.objects.for_tenant(tenant), public_id=variant_id)
        return variant.product, variant
    if product_id:
        product = get_object_or_404(Product.objects.for_tenant(tenant), public_id=product_id)
        return product, None
    raise ValidationError({"product_id": "Either product_id or variant_id is required."})


def resolve_item(tenant, product_id=None, variant_id=None):
    product, variant = resolve_product_variant(tenant, product_id, variant_id)
    return get_or_create_item(product=product, variant=variant)
