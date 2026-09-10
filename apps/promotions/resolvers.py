"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.employees.resolvers exactly.
"""

from django.shortcuts import get_object_or_404

from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.customers.models import Customer, CustomerGroup
from apps.products.models import Brand, Category, Product, ProductVariant

from .models import CouponCode, Promotion


def resolve_business(tenant):
    return get_object_or_404(BusinessProfile, tenant=tenant)


def resolve_promotion(tenant, promotion_id):
    return get_object_or_404(Promotion.objects.for_tenant(tenant), public_id=promotion_id)


def resolve_coupon(tenant, coupon_id):
    return get_object_or_404(CouponCode.objects.for_tenant(tenant), public_id=coupon_id)


def resolve_product(tenant, product_id):
    if not product_id:
        return None
    return get_object_or_404(Product.objects.for_tenant(tenant), public_id=product_id)


def resolve_variant(tenant, variant_id):
    if not variant_id:
        return None
    return get_object_or_404(ProductVariant.objects.for_tenant(tenant), public_id=variant_id)


def resolve_category(tenant, category_id):
    if not category_id:
        return None
    return get_object_or_404(Category.objects.for_tenant(tenant), public_id=category_id)


def resolve_brand(tenant, brand_id):
    if not brand_id:
        return None
    return get_object_or_404(Brand.objects.for_tenant(tenant), public_id=brand_id)


def resolve_customer(tenant, customer_id):
    if not customer_id:
        return None
    return get_object_or_404(Customer.objects.for_tenant(tenant), public_id=customer_id)


def resolve_customer_group(tenant, group_id):
    if not group_id:
        return None
    return get_object_or_404(CustomerGroup.objects.for_tenant(tenant), public_id=group_id)


def resolve_branch(tenant, branch_id):
    if not branch_id:
        return None
    return get_object_or_404(Branch.objects.for_tenant(tenant), public_id=branch_id)
