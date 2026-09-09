"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.purchasing.views.resolvers /
apps.customers.views.resolvers exactly.
"""

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from apps.branches.models import Branch
from apps.customers.models import Customer
from apps.products.models import Product, ProductVariant
from apps.warehouses.models import Warehouse


def resolve_customer(tenant, customer_id):
    if not customer_id:
        return None
    return get_object_or_404(Customer.objects.for_tenant(tenant), public_id=customer_id)


def resolve_warehouse(tenant, warehouse_id):
    return get_object_or_404(Warehouse.objects.for_tenant(tenant), public_id=warehouse_id)


def resolve_branch(tenant, branch_id):
    if not branch_id:
        return None
    return get_object_or_404(Branch.objects.for_tenant(tenant), public_id=branch_id)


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
