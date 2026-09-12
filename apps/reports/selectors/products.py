"""
Product / category / brand / variant reports (Phase 21 spec sections
18-25). All grouped aggregations over `SalesOrderLine` — the same
`COUNTED_STATUSES`/COGS policy `selectors/sales.py` documents in full.

GENERIC BY CONSTRUCTION (spec sections 24-25): category/brand reports
group by whatever `Category`/`Brand` a product actually has (Phase 06) —
nothing here assumes fashion-specific attributes. The variant report
reads whatever attribute values Phase 07's own generic `AttributeDefinition`/
`ProductAttributeValue` system holds for a variant — Size/Color, or
Storage/Capacity/Material/Weight/Edition, or anything else a tenant has
configured; none of those names are hard-coded here.
"""

from decimal import Decimal

from django.db.models import F, Sum

from .sales import MONEY, _base_lines
from ..dates import safe_percentage


def _line_aggregates(lines_qs, group_fields):
    return (
        lines_qs.values(*group_fields)
        .annotate(
            units_sold=Sum("quantity"),
            gross_sales=Sum("line_subtotal"),
            discount=Sum("discount_amount"),
            net_sales=Sum(F("line_subtotal") - F("discount_amount"), output_field=MONEY),
            cost=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY),
        )
    )


def _with_profit(rows):
    results = []
    for row in rows:
        net_sales = row.pop("net_sales") or Decimal("0")
        cost = row.pop("cost") or Decimal("0")
        profit = net_sales - cost
        row["net_sales"] = net_sales
        row["cost"] = cost
        row["gross_profit"] = profit
        row["margin_percent"] = safe_percentage(profit, net_sales)
        results.append(row)
    return results


def product_sales_report(*, tenant, period, branch=None, warehouse=None, category=None, brand=None):
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse)
    if category is not None:
        lines = lines.filter(product__category=category)
    if brand is not None:
        lines = lines.filter(product__brand=brand)

    from apps.returns.models import ReturnStatus

    rows = _line_aggregates(lines, ["product__public_id", "product__name", "product__sku"])

    from apps.returns.models import SalesReturnLine

    return_rows = SalesReturnLine.objects.filter(
        sales_return__status=ReturnStatus.COMPLETED, sales_return__tenant=tenant,
        sales_return__completed_at__date__gte=period.start_date, sales_return__completed_at__date__lte=period.end_date,
    ).values("sales_order_line__product__public_id").annotate(returned=Sum("refund_amount"))
    returns_by_product = {row["sales_order_line__product__public_id"]: row["returned"] for row in return_rows}

    results = []
    for row in list(rows):
        product_id = row["product__public_id"]
        returns = returns_by_product.get(product_id) or Decimal("0")
        # "Net Sales" means the SAME thing everywhere in this app (spec
        # section 10/85) — gross minus discount minus returns, exactly
        # sales_summary()'s own definition, never a narrower per-product
        # variant of it.
        net_sales = (row["gross_sales"] or Decimal("0")) - (row["discount"] or Decimal("0")) - returns
        cost = row["cost"] or Decimal("0")
        gross_profit = net_sales - cost
        results.append({
            "product_id": product_id,
            "product_name": row["product__name"],
            "sku": row["product__sku"],
            "units_sold": row["units_sold"] or Decimal("0"),
            "gross_sales": row["gross_sales"] or Decimal("0"),
            "discount": row["discount"] or Decimal("0"),
            "returns": returns,
            "net_sales": net_sales,
            "cost": cost,
            "gross_profit": gross_profit,
            "margin_percent": safe_percentage(gross_profit, net_sales),
        })
    return results


def top_products(*, tenant, period, sort_by="revenue", limit=10, branch=None, warehouse=None):
    rows = product_sales_report(tenant=tenant, period=period, branch=branch, warehouse=warehouse)
    key_map = {
        "revenue": lambda r: r["net_sales"], "units": lambda r: r["units_sold"],
        "profit": lambda r: r["gross_profit"], "margin": lambda r: r["margin_percent"] or Decimal("-999999"),
    }
    key = key_map.get(sort_by, key_map["revenue"])
    return sorted(rows, key=key, reverse=True)[:limit]


def worst_performing_products(*, tenant, period, sort_by="revenue", limit=10, branch=None, warehouse=None):
    """Spec section 22 — the SAME underlying numbers as `top_products()`,
    just ascending; never a subjective 'bad product' label, only the
    raw metric the caller asked to sort by."""
    rows = product_sales_report(tenant=tenant, period=period, branch=branch, warehouse=warehouse)
    key_map = {
        "revenue": lambda r: r["net_sales"], "units": lambda r: r["units_sold"],
        "profit": lambda r: r["gross_profit"], "margin": lambda r: r["margin_percent"] if r["margin_percent"] is not None else Decimal("999999"),
    }
    key = key_map.get(sort_by, key_map["revenue"])
    return sorted(rows, key=key)[:limit]


def category_report(*, tenant, period, branch=None, warehouse=None):
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse).filter(product__category__isnull=False)
    rows = _line_aggregates(lines, ["product__category__public_id", "product__category__name"])
    results = []
    for row in _with_profit(list(rows)):
        results.append({
            "category_id": row.pop("product__category__public_id"),
            "category_name": row.pop("product__category__name"),
            "units_sold": row["units_sold"] or Decimal("0"),
            "sales": row["net_sales"],
            "profit": row["gross_profit"],
            "margin_percent": row["margin_percent"],
        })
    return sorted(results, key=lambda r: r["sales"], reverse=True)


def brand_report(*, tenant, period, branch=None, warehouse=None):
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse).filter(product__brand__isnull=False)
    rows = (
        lines.values("product__brand__public_id", "product__brand__name")
        .annotate(
            units_sold=Sum("quantity"),
            net_sales=Sum(F("line_subtotal") - F("discount_amount"), output_field=MONEY),
            cost=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY),
        )
    )
    from django.db.models import Count

    distinct_products = {
        row["product__brand__public_id"]: row["count"]
        for row in lines.values("product__brand__public_id").annotate(count=Count("product", distinct=True))
    }
    results = []
    for row in rows:
        net_sales = row["net_sales"] or Decimal("0")
        cost = row["cost"] or Decimal("0")
        profit = net_sales - cost
        brand_id = row["product__brand__public_id"]
        results.append({
            "brand_id": brand_id, "brand_name": row["product__brand__name"],
            "products_sold": distinct_products.get(brand_id, 0),
            "units": row["units_sold"] or Decimal("0"),
            "sales": net_sales, "profit": profit, "margin_percent": safe_percentage(profit, net_sales),
        })
    return sorted(results, key=lambda r: r["sales"], reverse=True)


def variant_report(*, tenant, period, product=None, branch=None, warehouse=None):
    """Spec section 25 — attribute values come from whatever Phase 07's
    generic attribute system holds for each variant (Size/Color,
    Storage/Material/Weight/..., or nothing at all); never hard-coded."""
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse).filter(variant__isnull=False)
    if product is not None:
        lines = lines.filter(product=product)

    rows = list(
        lines.values("variant__public_id", "variant__sku", "product__public_id", "product__name")
        .annotate(units_sold=Sum("quantity"), sales=Sum(F("line_subtotal") - F("discount_amount"), output_field=MONEY))
        .order_by("-sales")
    )

    from apps.inventory.models import InventoryBalance

    stock_by_variant = {
        row["item__variant_id"]: row["stock"]
        for row in InventoryBalance.objects.filter(item__variant__isnull=False, item__product__tenant=tenant)
        .values("item__variant_id")
        .annotate(stock=Sum("on_hand_quantity"))
    }

    from apps.products.models import ProductVariant, ProductVariantAttributeValue

    variant_ids = [row["variant__public_id"] for row in rows]
    variants = {v.public_id: v for v in ProductVariant.objects.filter(public_id__in=variant_ids)}
    attrs_by_variant = {}
    for value in ProductVariantAttributeValue.objects.filter(variant__public_id__in=variant_ids).select_related("attribute", "option"):
        attrs_by_variant.setdefault(value.variant_id, {})[value.attribute.name] = value.option.value

    results = []
    for row in rows:
        variant = variants.get(row["variant__public_id"])
        attributes = attrs_by_variant.get(variant.pk, {}) if variant else {}
        results.append({
            "product_id": row["product__public_id"], "product_name": row["product__name"],
            "variant_id": row["variant__public_id"], "sku": row["variant__sku"],
            "attributes": attributes,
            "units_sold": row["units_sold"] or Decimal("0"), "sales": row["sales"] or Decimal("0"),
            "stock": stock_by_variant.get(variant.pk, Decimal("0")) if variant else Decimal("0"),
        })
    return results
