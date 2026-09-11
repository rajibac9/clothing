"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.promotions.resolvers exactly.
"""

from django.shortcuts import get_object_or_404

from apps.businesses.models import BusinessProfile
from apps.customers.models import Customer

from .models import LoyaltyAccount, LoyaltyProgram, LoyaltyTier


def resolve_business(tenant):
    return get_object_or_404(BusinessProfile, tenant=tenant)


def resolve_program(tenant, program_id):
    return get_object_or_404(LoyaltyProgram.objects.for_tenant(tenant), public_id=program_id)


def resolve_tier(tenant, tier_id):
    return get_object_or_404(LoyaltyTier.objects.filter(program__business__tenant=tenant), public_id=tier_id)


def resolve_account(tenant, account_id):
    return get_object_or_404(LoyaltyAccount.objects.for_tenant(tenant), public_id=account_id)


def resolve_customer(tenant, customer_id):
    if not customer_id:
        return None
    return get_object_or_404(Customer.objects.for_tenant(tenant), public_id=customer_id)
