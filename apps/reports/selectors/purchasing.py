"""
Purchase / supplier reports (Phase 21 spec sections 33-36). "Counted"
purchase orders exclude DRAFT/CANCELLED, the same posture Sales uses.
Delivery performance (spec section 36) is only ever computed from dates
`PurchaseOrder.expected_delivery_date`/`GoodsReceipt.receipt_date`
ALREADY carry — never fabricated when one side is missing.
"""

from decimal import Decimal

from django.db.models import Count, DecimalField, Min, Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncQuarter, TruncWeek, TruncYear

from apps.purchasing.models import GoodsReceipt, GoodsReceiptStatus, PurchaseOrder, PurchaseOrderStatus

from ..dates import safe_divide

MONEY = DecimalField(max_digits=18, decimal_places=4)

COUNTED_PO_STATUSES = [s for s in PurchaseOrderStatus.values if s not in (PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.CANCELLED)]
OUTSTANDING_PO_STATUSES = [PurchaseOrderStatus.SENT, PurchaseOrderStatus.PARTIALLY_RECEIVED]

_TRUNC_FUNCS = {"day": TruncDay, "week": TruncWeek, "month": TruncMonth, "quarter": TruncQuarter, "year": TruncYear}


def _base_orders(tenant, period, *, supplier=None):
    qs = PurchaseOrder.objects.filter(tenant=tenant, status__in=COUNTED_PO_STATUSES, order_date__gte=period.start_date, order_date__lte=period.end_date)
    if supplier is not None:
        qs = qs.filter(supplier=supplier)
    return qs


def purchase_summary(*, tenant, period, supplier=None):
    orders = _base_orders(tenant, period, supplier=supplier)
    totals = orders.aggregate(purchase_value=Sum("total_amount"), orders=Count("id"))
    received_qty = orders.aggregate(received=Sum("lines__received_quantity"))["received"] or Decimal("0")

    outstanding = PurchaseOrder.objects.filter(tenant=tenant, status__in=OUTSTANDING_PO_STATUSES)
    if supplier is not None:
        outstanding = outstanding.filter(supplier=supplier)
    outstanding_value = outstanding.aggregate(v=Sum("total_amount"))["v"] or Decimal("0")

    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "purchase_orders": totals["orders"] or 0,
        "purchase_value": totals["purchase_value"] or Decimal("0"),
        "received_quantity": received_qty,
        "outstanding_purchases": outstanding_value,
        "returns_to_supplier": None,  # no supplier-return workflow exists in this ERP yet — see module docstring
    }


def purchase_trend(*, tenant, period, grouping="month", supplier=None):
    trunc = _TRUNC_FUNCS.get(grouping)
    if trunc is None:
        from common.exceptions.exceptions import ApplicationError

        raise ApplicationError(f"Unknown grouping '{grouping}'.")
    orders = _base_orders(tenant, period, supplier=supplier)
    rows = (
        orders.annotate(bucket=trunc("order_date")).values("bucket")
        .annotate(purchase_value=Sum("total_amount"), orders=Count("id"), units=Sum("lines__quantity"))
        .order_by("bucket")
    )
    return [
        {"date": row["bucket"], "purchase_value": row["purchase_value"] or Decimal("0"), "orders": row["orders"], "units": row["units"] or Decimal("0")}
        for row in rows
    ]


def supplier_report(*, tenant, period):
    from apps.accounting.services.ar_ap import supplier_payable_balance
    from apps.suppliers.models import Supplier

    orders = _base_orders(tenant, period)
    rows = list(orders.values("supplier__public_id", "supplier__name").annotate(purchase_value=Sum("total_amount"), orders=Count("id")).order_by("-purchase_value"))

    results = []
    for row in rows:
        supplier = Supplier.objects.get(public_id=row["supplier__public_id"])
        outstanding = supplier_payable_balance(tenant=tenant, supplier=supplier)
        results.append({
            "supplier_id": row["supplier__public_id"], "supplier_name": row["supplier__name"],
            "purchase_value": row["purchase_value"] or Decimal("0"), "orders": row["orders"],
            "outstanding": outstanding, "returned_value": None,  # see purchase_summary()'s own note
        })
    return results


def supplier_performance(*, tenant, period, supplier=None):
    """Spec section 36 — delivery performance is computed ONLY from POs
    that have BOTH an `expected_delivery_date` and at least one posted
    `GoodsReceipt`; every other PO is simply excluded from the average
    rather than guessed at."""
    orders = _base_orders(tenant, period, supplier=supplier).filter(expected_delivery_date__isnull=False)
    po_ids = list(orders.values_list("id", flat=True))
    first_receipt_date = {
        row["purchase_order_id"]: row["first_date"]
        for row in GoodsReceipt.objects.filter(purchase_order_id__in=po_ids, status=GoodsReceiptStatus.POSTED)
        .values("purchase_order_id").annotate(first_date=Min("receipt_date"))
    }
    deltas = []
    for po in orders:
        actual = first_receipt_date.get(po.id)
        if actual is not None:
            deltas.append((actual - po.expected_delivery_date).days)

    order_count = orders.count()
    line_totals = orders.aggregate(total_value=Sum("total_amount"))
    return {
        "purchase_volume": order_count,
        "average_purchase_cost": safe_divide(line_totals["total_value"], order_count),
        "average_delivery_delay_days": (sum(deltas) / len(deltas)) if deltas else None,
        "on_time_delivery_rate": safe_divide(len([d for d in deltas if d <= 0]) if deltas else 0, len(deltas)) if deltas else None,
        "return_rate": None,  # see purchase_summary()'s own note — no supplier-return workflow exists yet
    }
