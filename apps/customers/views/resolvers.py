"""
Shared "never trust a client-supplied id" resolution helper (Development
Rule 12), mirroring apps.suppliers.views.resolvers exactly.
"""

from django.shortcuts import get_object_or_404

from ..models import CustomerGroup


def resolve_customer_group(tenant, group_id):
    if not group_id:
        return None
    return get_object_or_404(CustomerGroup.objects.for_tenant(tenant), public_id=group_id)
