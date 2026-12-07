"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.payments.resolvers exactly.
"""

from django.db.models import Q
from django.shortcuts import get_object_or_404

from apps.sales.models import SalesOrder, SalesOrderLine
from apps.warehouses.models import Warehouse

from .models import ReturnReason


def resolve_sales_order(tenant, sales_order_id):
    return get_object_or_404(SalesOrder.objects.for_tenant(tenant), public_id=sales_order_id)


def resolve_warehouse(tenant, warehouse_id):
    if not warehouse_id:
        return None
    return get_object_or_404(Warehouse.objects.for_tenant(tenant), public_id=warehouse_id)


def resolve_sales_order_line(sales_order, sales_order_line_id):
    return get_object_or_404(SalesOrderLine.objects.filter(sales_order=sales_order), pk=sales_order_line_id)


def resolve_return_reason(tenant, reason_id):
    return get_object_or_404(
        ReturnReason.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant)),
        public_id=reason_id,
    )
