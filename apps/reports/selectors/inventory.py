"""
Inventory reports (Phase 21 spec sections 26-32).

INVENTORY VALUE (spec section 27) uses `Product.cost_price` — the SAME
official, "best-effort", live valuation input Phase 17's own posting
engine uses (see `apps.accounting.services.posting`'s own docstring) —
never a second FIFO/weighted-average engine, which this project has
never built anywhere.

LOW STOCK (spec section 28) only ever considers a balance that actually
has a configured `reorder_level > 0` — "only show products with
configured reorder rules... do not guess reorder quantities."

INVENTORY AGING (spec section 32) is a MINIMAL, honest approximation:
for each balance, the age is measured from the most recent stock-
INCREASING movement (RECEIPT/OPENING/ADJUSTMENT_IN/TRANSFER_IN/
RETURN_IN) — i.e. "how long has SOME of what's currently on hand been
sitting here since it last grew" — never a fabricated purchase date
(spec's own explicit warning) and never a full FIFO per-unit lot
replay (this project's `StockMovement` rows do not carry a per-unit
cost, so a true FIFO-aged valuation is not reconstructable — this
limitation is documented, not silently papered over, per spec section
87).
"""

from decimal import Decimal

from django.db.models import DecimalField, F, Max, Sum

from apps.inventory.models import InventoryBalance, StockMovement, StockMovementType

from ..dates import safe_divide

MONEY = DecimalField(max_digits=18, decimal_places=4)

_INCREASING_TYPES = [
    StockMovementType.OPENING, StockMovementType.RECEIPT, StockMovementType.ADJUSTMENT_IN,
    StockMovementType.TRANSFER_IN, StockMovementType.RETURN_IN,
]


def _tenant_balances(tenant, *, warehouse=None, branch=None, category=None, brand=None):
    qs = InventoryBalance.objects.filter(item__product__tenant=tenant, is_active=True)
    if warehouse is not None:
        qs = qs.filter(warehouse=warehouse)
    if branch is not None:
        qs = qs.filter(warehouse__branch=branch)
    if category is not None:
        qs = qs.filter(item__product__category=category)
    if brand is not None:
        qs = qs.filter(item__product__brand=brand)
    return qs


def inventory_dashboard(*, tenant, warehouse=None, branch=None):
    balances = _tenant_balances(tenant, warehouse=warehouse, branch=branch)
    totals = balances.aggregate(
        total_units=Sum("on_hand_quantity"),
        inventory_value=Sum(F("on_hand_quantity") * F("item__product__cost_price"), output_field=MONEY),
    )
    total_products = balances.values("item__product_id").distinct().count()
    total_skus = balances.count()
    low_stock = balances.filter(reorder_level__gt=0, on_hand_quantity__lte=F("reorder_level")).count()
    out_of_stock = balances.filter(on_hand_quantity__lte=0).count()
    overstock = balances.filter(reorder_level__gt=0, on_hand_quantity__gt=F("reorder_level") * 3).count()

    return {
        "total_products": total_products,
        "total_skus": total_skus,
        "total_units": totals["total_units"] or Decimal("0"),
        "inventory_value": totals["inventory_value"] or Decimal("0"),
        "low_stock_items": low_stock,
        "out_of_stock_items": out_of_stock,
        "overstock_items": overstock,
    }


def low_stock_report(*, tenant, warehouse=None, branch=None):
    balances = _tenant_balances(tenant, warehouse=warehouse, branch=branch).filter(
        reorder_level__gt=0, on_hand_quantity__lte=F("reorder_level")
    ).select_related("item__product", "item__variant", "warehouse", "warehouse__branch")

    return [
        {
            "product_id": b.item.product.public_id, "product_name": b.item.display_name, "sku": b.item.sku,
            "warehouse_id": b.warehouse.public_id, "warehouse_name": b.warehouse.name,
            "branch_id": b.warehouse.branch.public_id if b.warehouse.branch_id else None,
            "current_stock": b.on_hand_quantity, "reorder_level": b.reorder_level,
            "suggested_reorder": b.reorder_quantity,
        }
        for b in balances
    ]


def out_of_stock_report(*, tenant, warehouse=None, branch=None, category=None, brand=None):
    balances = _tenant_balances(tenant, warehouse=warehouse, branch=branch, category=category, brand=brand).filter(
        on_hand_quantity__lte=0
    ).select_related("item__product", "item__variant", "warehouse")

    item_ids = [b.item_id for b in balances]
    last_sold = {
        row["item_id"]: row["last_sold"]
        for row in StockMovement.objects.filter(tenant=tenant, item_id__in=item_ids, movement_type=StockMovementType.SALE)
        .values("item_id").annotate(last_sold=Max("occurred_at"))
    }
    return [
        {
            "product_id": b.item.product.public_id, "product_name": b.item.display_name, "sku": b.item.sku,
            "warehouse_id": b.warehouse.public_id, "warehouse_name": b.warehouse.name,
            "current_stock": b.on_hand_quantity, "last_sold": last_sold.get(b.item_id),
        }
        for b in balances
    ]


def inventory_turnover(*, tenant, period, warehouse=None, branch=None):
    """Spec section 30: `Inventory Turnover = COGS / Average Inventory`
    for the given period. Average inventory is approximated as
    `(current_inventory_value) ` when no historical snapshot exists —
    this project keeps no daily inventory-value history, so a true
    "(opening + closing) / 2" cannot be reconstructed; the CURRENT value
    is used as the best available denominator and this simplification is
    documented here rather than silently assumed (spec section 87)."""
    from .sales import _base_lines

    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse)
    cogs = lines.aggregate(cogs=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY))["cogs"] or Decimal("0")
    current_value = inventory_dashboard(tenant=tenant, warehouse=warehouse, branch=branch)["inventory_value"]
    return {
        "cost_of_goods_sold": cogs,
        "average_inventory_value": current_value,
        "turnover_ratio": safe_divide(cogs, current_value, places="0.0001"),
        "note": "Average inventory approximated as the CURRENT inventory value — this project keeps no periodic inventory-value history to compute a true (opening + closing) / 2 average.",
    }


def stock_movement_report(*, tenant, period, product=None, warehouse=None):
    qs = StockMovement.objects.filter(tenant=tenant, occurred_at__gte=period.start_at, occurred_at__lt=period.end_at).select_related(
        "item__product", "item__variant", "warehouse"
    ).order_by("occurred_at")
    if product is not None:
        qs = qs.filter(item__product=product)
    if warehouse is not None:
        qs = qs.filter(warehouse=warehouse)

    rows = []
    for movement in qs:
        rows.append({
            "date": movement.occurred_at, "product_id": movement.item.product.public_id, "sku": movement.item.sku,
            "warehouse_id": movement.warehouse.public_id, "movement_type": movement.movement_type,
            "quantity_in": movement.quantity if movement.quantity > 0 else Decimal("0"),
            "quantity_out": -movement.quantity if movement.quantity < 0 else Decimal("0"),
            "reference": f"{movement.reference_type}:{movement.reference_id}" if movement.reference_type else "",
        })
    return rows


def inventory_aging_report(*, tenant, warehouse=None, branch=None):
    balances = _tenant_balances(tenant, warehouse=warehouse, branch=branch).filter(on_hand_quantity__gt=0).select_related(
        "item__product", "item__variant", "warehouse"
    )
    item_ids = [b.item_id for b in balances]
    last_increase = {
        row["item_id"]: row["last_at"]
        for row in StockMovement.objects.filter(tenant=tenant, item_id__in=item_ids, movement_type__in=_INCREASING_TYPES)
        .values("item_id").annotate(last_at=Max("occurred_at"))
    }
    from django.utils import timezone as dj_tz

    now = dj_tz.now()
    buckets = {"0-30": [], "31-60": [], "61-90": [], "91-180": [], "180+": [], "unknown": []}
    for b in balances:
        last_at = last_increase.get(b.item_id)
        row = {
            "product_id": b.item.product.public_id, "product_name": b.item.display_name, "sku": b.item.sku,
            "warehouse_id": b.warehouse.public_id, "quantity": b.on_hand_quantity,
            "inventory_value": (b.on_hand_quantity * (b.item.product.cost_price or Decimal("0"))),
        }
        if last_at is None:
            buckets["unknown"].append(row)
            continue
        age_days = (now - last_at).days
        row["age_days"] = age_days
        if age_days <= 30:
            buckets["0-30"].append(row)
        elif age_days <= 60:
            buckets["31-60"].append(row)
        elif age_days <= 90:
            buckets["61-90"].append(row)
        elif age_days <= 180:
            buckets["91-180"].append(row)
        else:
            buckets["180+"].append(row)
    return buckets
