"""
Shared "never trust a client-supplied id" resolution helper (Development
Rule 12; Phase 09 spec section 24), mirroring
apps.inventory.views.resolvers exactly.
"""

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from apps.products.models import Product, ProductVariant

from ..models import Supplier


def resolve_supplier(tenant, supplier_id):
    return get_object_or_404(Supplier.objects.for_tenant(tenant), public_id=supplier_id)


def resolve_product_variant(tenant, product_id=None, variant_id=None):
    """Returns (product, variant) — `variant` is None for a simple
    product reference. A variant_id, when given, is authoritative."""
    if variant_id:
        variant = get_object_or_404(ProductVariant.objects.for_tenant(tenant), public_id=variant_id)
        return variant.product, variant
    if product_id:
        product = get_object_or_404(Product.objects.for_tenant(tenant), public_id=product_id)
        return product, None
    raise ValidationError({"product_id": "Either product_id or variant_id is required."})
