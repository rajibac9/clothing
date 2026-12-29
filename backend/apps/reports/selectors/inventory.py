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

from django.db.models import DecimalField, F, Max, Q, Sum
from django.db.models.functions import Coalesce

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


def _variant_attr_maps(variant_ids):
    if not variant_ids:
        return {}, {}
    from apps.products.models import ProductVariantAttributeValue

    by_name = {}
    by_code = {}
    for av in ProductVariantAttributeValue.objects.filter(variant_id__in=variant_ids).select_related(
        "attribute", "option"
    ):
        by_name.setdefault(av.variant_id, {})[av.attribute.name] = av.option.value
        by_code.setdefault(av.variant_id, {})[av.attribute.code.lower()] = av.option.value
    return by_name, by_code


def low_stock_report(*, tenant, warehouse=None, branch=None, category=None, brand=None):
    balances = list(
        _tenant_balances(tenant, warehouse=warehouse, branch=branch, category=category, brand=brand)
        .filter(reorder_level__gt=0, on_hand_quantity__lte=F("reorder_level"))
        .select_related("item__product", "item__variant", "warehouse", "warehouse__branch")
    )
    variant_ids = [b.item.variant_id for b in balances if b.item.variant_id]
    attrs_by_name, attrs_by_code = _variant_attr_maps(variant_ids)

    return [
        {
            "product_id": b.item.product.public_id,
            "variant_id": b.item.variant.public_id if b.item.variant_id else None,
            "product_name": b.item.display_name,
            "sku": b.item.sku,
            "size": attrs_by_code.get(b.item.variant_id, {}).get("size", ""),
            "color": (
                attrs_by_code.get(b.item.variant_id, {}).get("color")
                or attrs_by_code.get(b.item.variant_id, {}).get("colour", "")
            ),
            "attributes": attrs_by_name.get(b.item.variant_id, {}),
            "warehouse_id": b.warehouse.public_id,
            "warehouse_name": b.warehouse.name,
            "branch_id": b.warehouse.branch.public_id if b.warehouse.branch_id else None,
            "current_stock": b.on_hand_quantity,
            "reorder_level": b.reorder_level,
            "suggested_reorder": b.reorder_quantity,
        }
        for b in balances
    ]


def out_of_stock_report(*, tenant, warehouse=None, branch=None, category=None, brand=None):
    balances = list(
        _tenant_balances(tenant, warehouse=warehouse, branch=branch, category=category, brand=brand)
        .filter(on_hand_quantity__lte=0)
        .select_related("item__product", "item__variant", "warehouse", "warehouse__branch")
    )

    item_ids = [b.item_id for b in balances]
    variant_ids = [b.item.variant_id for b in balances if b.item.variant_id]
    attrs_by_name, attrs_by_code = _variant_attr_maps(variant_ids)

    last_sold = {
        row["item_id"]: row["last_sold"]
        for row in StockMovement.objects.filter(tenant=tenant, item_id__in=item_ids, movement_type=StockMovementType.SALE)
        .values("item_id").annotate(last_sold=Max("occurred_at"))
    }
    return [
        {
            "product_id": b.item.product.public_id,
            "variant_id": b.item.variant.public_id if b.item.variant_id else None,
            "product_name": b.item.display_name,
            "sku": b.item.sku,
            "size": attrs_by_code.get(b.item.variant_id, {}).get("size", ""),
            "color": (
                attrs_by_code.get(b.item.variant_id, {}).get("color")
                or attrs_by_code.get(b.item.variant_id, {}).get("colour", "")
            ),
            "attributes": attrs_by_name.get(b.item.variant_id, {}),
            "warehouse_id": b.warehouse.public_id,
            "warehouse_name": b.warehouse.name,
            "current_stock": b.on_hand_quantity,
            "last_sold": last_sold.get(b.item_id),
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
    # Promising a piece to an order, or letting it go, moves nothing off the shelf.
    qs = StockMovement.objects.filter(
        tenant=tenant, occurred_at__gte=period.start_at, occurred_at__lt=period.end_at, movement_type__in=StockMovementType.on_hand_types()
    ).select_related(
        "item__product", "item__variant", "warehouse"
    ).order_by("occurred_at")
    if product is not None:
        qs = qs.filter(item__product=product)
    if warehouse is not None:
        qs = qs.filter(warehouse=warehouse)

    rows = []
    for movement in qs:
        rows.append({
            "date": movement.occurred_at, "product_id": movement.item.product.public_id,
            "product_name": movement.item.display_name, "sku": movement.item.sku,
            "warehouse_id": movement.warehouse.public_id, "warehouse_name": movement.warehouse.name,
            "movement_type": movement.movement_type,
            "quantity_in": movement.quantity if movement.quantity > 0 else Decimal("0"),
            "quantity_out": -movement.quantity if movement.quantity < 0 else Decimal("0"),
            "reference": f"{movement.reference_type}:{movement.reference_id}" if movement.reference_type else "",
        })
    return rows


def inventory_aging_report(*, tenant, warehouse=None, branch=None, category=None, brand=None):
    balances = list(
        _tenant_balances(tenant, warehouse=warehouse, branch=branch, category=category, brand=brand)
        .filter(on_hand_quantity__gt=0)
        .select_related("item__product", "item__variant", "warehouse", "warehouse__branch")
    )
    item_ids = [b.item_id for b in balances]
    variant_ids = [b.item.variant_id for b in balances if b.item.variant_id]
    attrs_by_name, attrs_by_code = _variant_attr_maps(variant_ids)

    last_increase = {
        row["item_id"]: row["last_at"]
        for row in StockMovement.objects.filter(tenant=tenant, item_id__in=item_ids, movement_type__in=_INCREASING_TYPES)
        .values("item_id").annotate(last_at=Max("occurred_at"))
    }
    last_sold = {
        row["item_id"]: row["last_at"]
        for row in StockMovement.objects.filter(tenant=tenant, item_id__in=item_ids, movement_type=StockMovementType.SALE)
        .values("item_id").annotate(last_at=Max("occurred_at"))
    }
    from django.utils import timezone as dj_tz

    now = dj_tz.now()
    buckets = {"0-30": [], "31-60": [], "61-90": [], "91-180": [], "180+": [], "unknown": []}
    for b in balances:
        last_at = last_increase.get(b.item_id)
        sold_at = last_sold.get(b.item_id)
        unit_cost = (
            b.item.variant.effective_cost_price if b.item.variant_id else (b.item.product.cost_price or Decimal("0"))
        )
        row = {
            "product_id": b.item.product.public_id,
            "variant_id": b.item.variant.public_id if b.item.variant_id else None,
            "product_name": b.item.display_name,
            "sku": b.item.sku,
            "size": attrs_by_code.get(b.item.variant_id, {}).get("size", ""),
            "color": (
                attrs_by_code.get(b.item.variant_id, {}).get("color")
                or attrs_by_code.get(b.item.variant_id, {}).get("colour", "")
            ),
            "attributes": attrs_by_name.get(b.item.variant_id, {}),
            "warehouse_id": b.warehouse.public_id,
            "warehouse_name": b.warehouse.name,
            "quantity": b.on_hand_quantity,
            "inventory_value": (b.on_hand_quantity * unit_cost),
            "last_sold_at": sold_at,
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


def variant_stock_report(
    *,
    tenant,
    warehouse=None,
    branch=None,
    category=None,
    brand=None,
    product=None,
    size=None,
    color=None,
    stock_status=None,
):
    """
    Retail Variant Stock Report (Phase A section 4.5.1):
    Full variant & product stock breakdown across branches/warehouses with
    Size, Color, on-hand, reserved, available, reorder threshold, cost
    valuation, retail valuation, and stock status (`in_stock`, `low_stock`, `out_of_stock`).
    """
    qs = _tenant_balances(tenant, warehouse=warehouse, branch=branch, category=category, brand=brand).select_related(
        "item__product",
        "item__product__category",
        "item__product__brand",
        "item__variant",
        "warehouse",
        "warehouse__branch",
    )
    if product is not None:
        qs = qs.filter(item__product=product)
    if size:
        qs = qs.filter(
            item__variant__attribute_values__attribute__code__iexact="size",
        ).filter(
            Q(item__variant__attribute_values__option__code__iexact=size)
            | Q(item__variant__attribute_values__option__value__iexact=size)
        )
    if color:
        qs = qs.filter(
            item__variant__attribute_values__attribute__code__in=["color", "colour"],
        ).filter(
            Q(item__variant__attribute_values__option__code__iexact=color)
            | Q(item__variant__attribute_values__option__value__iexact=color)
        )

    balances = list(qs.distinct().order_by("item__product__name", "item__variant__sku", "warehouse__name"))
    variant_ids = [b.item.variant_id for b in balances if b.item.variant_id]
    attrs_by_name, attrs_by_code = _variant_attr_maps(variant_ids)

    rows = []
    for b in balances:
        on_hand = b.on_hand_quantity
        if on_hand <= 0:
            status_val = "out_of_stock"
        elif b.is_low_stock:
            status_val = "low_stock"
        else:
            status_val = "in_stock"

        if stock_status and status_val != stock_status:
            continue

        unit_cost = (
            b.item.variant.effective_cost_price if b.item.variant_id else (b.item.product.cost_price or Decimal("0"))
        )
        sell_price = (
            b.item.variant.effective_selling_price
            if b.item.variant_id
            else (b.item.product.selling_price or Decimal("0"))
        )
        codes = attrs_by_code.get(b.item.variant_id, {})

        rows.append(
            {
                "product_id": b.item.product.public_id,
                "variant_id": b.item.variant.public_id if b.item.variant_id else None,
                "product_name": b.item.display_name,
                "base_product_name": b.item.product.name,
                "sku": b.item.sku,
                "barcode": b.item.barcode,
                "category_name": b.item.product.category.name if b.item.product.category_id else "",
                "brand_name": b.item.product.brand.name if b.item.product.brand_id else "",
                "size": codes.get("size", ""),
                "color": codes.get("color") or codes.get("colour", ""),
                "attributes": attrs_by_name.get(b.item.variant_id, {}),
                "branch_id": b.warehouse.branch.public_id if b.warehouse.branch_id else None,
                "branch_name": b.warehouse.branch.name if b.warehouse.branch_id else "",
                "warehouse_id": b.warehouse.public_id,
                "warehouse_name": b.warehouse.name,
                "on_hand_quantity": on_hand,
                "reserved_quantity": b.reserved_quantity,
                "available_quantity": b.available_quantity,
                "reorder_level": b.reorder_level,
                "unit_cost": unit_cost,
                "selling_price": sell_price,
                "inventory_value": on_hand * unit_cost,
                "retail_value": on_hand * sell_price,
                "stock_status": status_val,
            }
        )
    return rows


def slow_moving_report(
    *,
    tenant,
    period,
    warehouse=None,
    branch=None,
    category=None,
    brand=None,
):
    """
    Slow-Moving & Dead-Stock Variant Report (Phase A section 4.5.5):
    Identifies stocked variants/items with zero or low sales velocity in
    the selected period, enriched with days since last sale and stock age.
    """
    from django.utils import timezone as dj_tz
    from .sales import _base_lines

    balances = list(
        _tenant_balances(tenant, warehouse=warehouse, branch=branch, category=category, brand=brand)
        .filter(on_hand_quantity__gt=0)
        .select_related("item__product", "item__variant", "warehouse", "warehouse__branch")
    )
    if not balances:
        return []

    item_ids = [b.item_id for b in balances]
    variant_ids = [b.item.variant_id for b in balances if b.item.variant_id]
    attrs_by_name, attrs_by_code = _variant_attr_maps(variant_ids)

    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse)
    sales_by_key = {}
    for row in lines.values("product_id", "variant_id").annotate(
        units=Sum("quantity"),
        net_sales=Sum(F("line_subtotal") - F("discount_amount"), output_field=MONEY),
    ):
        sales_by_key[(row["product_id"], row["variant_id"])] = (
            row["units"] or Decimal("0"),
            row["net_sales"] or Decimal("0"),
        )

    last_sold_map = {
        row["item_id"]: row["last_at"]
        for row in StockMovement.objects.filter(
            tenant=tenant, item_id__in=item_ids, movement_type=StockMovementType.SALE
        )
        .values("item_id")
        .annotate(last_at=Max("occurred_at"))
    }
    last_increase_map = {
        row["item_id"]: row["last_at"]
        for row in StockMovement.objects.filter(
            tenant=tenant, item_id__in=item_ids, movement_type__in=_INCREASING_TYPES
        )
        .values("item_id")
        .annotate(last_at=Max("occurred_at"))
    }

    now = dj_tz.now()
    rows = []
    for b in balances:
        key = (b.item.product_id, b.item.variant_id)
        units_sold, net_sales = sales_by_key.get(key, (Decimal("0"), Decimal("0")))
        last_sold_at = last_sold_map.get(b.item_id)
        last_inc_at = last_increase_map.get(b.item_id)
        days_since_sale = (now - last_sold_at).days if last_sold_at else None
        age_days = (now - last_inc_at).days if last_inc_at else None

        unit_cost = (
            b.item.variant.effective_cost_price if b.item.variant_id else (b.item.product.cost_price or Decimal("0"))
        )
        codes = attrs_by_code.get(b.item.variant_id, {})

        rows.append(
            {
                "product_id": b.item.product.public_id,
                "variant_id": b.item.variant.public_id if b.item.variant_id else None,
                "product_name": b.item.display_name,
                "sku": b.item.sku,
                "size": codes.get("size", ""),
                "color": codes.get("color") or codes.get("colour", ""),
                "attributes": attrs_by_name.get(b.item.variant_id, {}),
                "warehouse_id": b.warehouse.public_id,
                "warehouse_name": b.warehouse.name,
                "on_hand_quantity": b.on_hand_quantity,
                "inventory_value": b.on_hand_quantity * unit_cost,
                "units_sold_in_period": units_sold,
                "net_sales_in_period": net_sales,
                "last_sold_at": last_sold_at,
                "days_since_last_sale": days_since_sale,
                "age_days": age_days,
                "is_dead_stock": units_sold <= 0,
            }
        )

    return sorted(
        rows,
        key=lambda r: (
            r["units_sold_in_period"],
            -(r["days_since_last_sale"] if r["days_since_last_sale"] is not None else 999999),
            -(r["age_days"] if r["age_days"] is not None else 0),
            -r["inventory_value"],
        ),
    )
