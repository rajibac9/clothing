"""
Small view-layer helpers shared by the redemption/validate-redemption
endpoints — resolving and validating an OPTIONAL SalesOrder context
without ever trusting that a client-supplied `sales_order_id` actually
belongs to the account/customer making the request (Development Rule 12).
"""

from django.shortcuts import get_object_or_404

from common.exceptions.exceptions import ApplicationError

from apps.sales.models import SalesOrder

from ..services.earning import calculate_qualifying_spend


def resolve_owned_sales_order(tenant, customer_id, sales_order_id):
    if not sales_order_id:
        return None
    sales_order = get_object_or_404(SalesOrder.objects.for_tenant(tenant), public_id=sales_order_id)
    if sales_order.customer_id != customer_id:
        raise ApplicationError("This sales order does not belong to this loyalty account's customer.")
    return sales_order


def qualifying_spend_for_order(sales_order):
    return calculate_qualifying_spend(list(sales_order.lines.all()))
