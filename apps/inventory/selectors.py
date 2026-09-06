"""
Read-only query helpers — kept separate from services/ (which is
reserved for state-changing operations) so a view's "just show me data"
path never gets mixed up with one that mutates a balance.
"""

from django.db.models import F

from .models import InventoryBalance


def low_stock_balances(tenant):
    """See InventoryBalance.is_low_stock's docstring for why this is
    evaluated against AVAILABLE quantity, not on-hand — kept as one
    shared queryset expression so the API view and any future
    report/reorder job compute the exact same thing."""
    return (
        InventoryBalance.objects.for_tenant(tenant)
        .filter(is_active=True)
        .annotate(_available=F("on_hand_quantity") - F("reserved_quantity"))
        .filter(_available__lte=F("reorder_level"))
    )
