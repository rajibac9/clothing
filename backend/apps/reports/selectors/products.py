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
from django.db.models.functions import Coalesce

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
            cost=Sum(
                F("quantity") * Coalesce(F("variant__cost_price"), F("product__cost_price")),
                output_field=MONEY,
            ),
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


def top_products(*, tenant, period, sort_by="revenue", limit=10, branch=None, warehouse=None, category=None, brand=None):
    rows = product_sales_report(
        tenant=tenant, period=period, branch=branch, warehouse=warehouse, category=category, brand=brand
    )
    key_map = {
        "revenue": lambda r: r["net_sales"], "units": lambda r: r["units_sold"],
        "profit": lambda r: r["gross_profit"], "margin": lambda r: r["margin_percent"] or Decimal("-999999"),
    }
    key = key_map.get(sort_by, key_map["revenue"])
    return sorted(rows, key=key, reverse=True)[:limit]


def worst_performing_products(
    *, tenant, period, sort_by="revenue", limit=10, branch=None, warehouse=None, category=None, brand=None
):
    """Spec section 22 — the SAME underlying numbers as `top_products()`,
    just ascending; never a subjective 'bad product' label, only the
    raw metric the caller asked to sort by."""
    rows = product_sales_report(
        tenant=tenant, period=period, branch=branch, warehouse=warehouse, category=category, brand=brand
    )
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


def variant_report(
    *,
    tenant,
    period,
    product=None,
    branch=None,
    warehouse=None,
    category=None,
    brand=None,
    sort_by="revenue",
    limit=None,
):
    """Spec section 25 — attribute values come from whatever Phase 07's
    generic attribute system holds for each variant (Size/Color,
    Storage/Material/Weight/..., or nothing at all); never hard-coded."""
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse).filter(variant__isnull=False)
    if product is not None:
        lines = lines.filter(product=product)
    if category is not None:
        lines = lines.filter(product__category=category)
    if brand is not None:
        lines = lines.filter(product__brand=brand)

    rows = list(
        lines.values("variant__public_id", "variant__sku", "product__public_id", "product__name")
        .annotate(
            units_sold=Sum("quantity"),
            gross_sales=Sum("line_subtotal"),
            discount=Sum("discount_amount"),
            sales=Sum(F("line_subtotal") - F("discount_amount"), output_field=MONEY),
            cost=Sum(
                F("quantity") * Coalesce(F("variant__cost_price"), F("product__cost_price")),
                output_field=MONEY,
            ),
        )
        .order_by("-sales")
    )

    from apps.inventory.models import InventoryBalance
    from apps.returns.models import ReturnStatus, SalesReturnLine

    balances_qs = InventoryBalance.objects.filter(item__variant__isnull=False, item__product__tenant=tenant)
    if warehouse is not None:
        balances_qs = balances_qs.filter(warehouse=warehouse)
    if branch is not None:
        balances_qs = balances_qs.filter(warehouse__branch=branch)

    stock_by_variant = {
        row["item__variant_id"]: row["stock"]
        for row in balances_qs.values("item__variant_id").annotate(stock=Sum("on_hand_quantity"))
    }

    return_rows = SalesReturnLine.objects.filter(
        sales_return__status=ReturnStatus.COMPLETED,
        sales_return__tenant=tenant,
        sales_return__completed_at__date__gte=period.start_date,
        sales_return__completed_at__date__lte=period.end_date,
        sales_order_line__variant__isnull=False,
    ).values("sales_order_line__variant__public_id").annotate(
        returned=Sum("refund_amount"),
        return_qty=Sum("quantity"),
    )
    returns_by_variant = {
        row["sales_order_line__variant__public_id"]: (
            row["returned"] or Decimal("0"),
            row["return_qty"] or Decimal("0"),
        )
        for row in return_rows
    }

    from apps.products.models import ProductVariant, ProductVariantAttributeValue

    variant_ids = [row["variant__public_id"] for row in rows]
    variants = {v.public_id: v for v in ProductVariant.objects.filter(public_id__in=variant_ids)}
    attrs_by_variant = {}
    attrs_code_by_variant = {}
    for value in ProductVariantAttributeValue.objects.filter(variant__public_id__in=variant_ids).select_related(
        "attribute", "option"
    ):
        attrs_by_variant.setdefault(value.variant_id, {})[value.attribute.name] = value.option.value
        attrs_code_by_variant.setdefault(value.variant_id, {})[value.attribute.code.lower()] = value.option.value

    results = []
    for row in rows:
        variant = variants.get(row["variant__public_id"])
        attributes = attrs_by_variant.get(variant.pk, {}) if variant else {}
        codes_map = attrs_code_by_variant.get(variant.pk, {}) if variant else {}
        ret_amount, ret_qty = returns_by_variant.get(row["variant__public_id"], (Decimal("0"), Decimal("0")))
        gross = row["gross_sales"] or Decimal("0")
        discount = row["discount"] or Decimal("0")
        net_sales = gross - discount - ret_amount
        cost = row["cost"] or Decimal("0")
        gross_profit = net_sales - cost

        results.append(
            {
                "product_id": row["product__public_id"],
                "product_name": row["product__name"],
                "variant_id": row["variant__public_id"],
                "sku": row["variant__sku"],
                "size": codes_map.get("size", ""),
                "color": codes_map.get("color") or codes_map.get("colour", ""),
                "attributes": attributes,
                "units_sold": row["units_sold"] or Decimal("0"),
                "return_units": ret_qty,
                "gross_sales": gross,
                "discount": discount,
                "returns": ret_amount,
                "net_sales": net_sales,
                "sales": row["sales"] or Decimal("0"),
                "cost": cost,
                "gross_profit": gross_profit,
                "margin_percent": safe_percentage(gross_profit, net_sales),
                "stock": stock_by_variant.get(variant.pk, Decimal("0")) if variant else Decimal("0"),
            }
        )

    key_map = {
        "revenue": lambda r: r["net_sales"],
        "units": lambda r: r["units_sold"],
        "profit": lambda r: r["gross_profit"],
        "margin": lambda r: r["margin_percent"] if r["margin_percent"] is not None else Decimal("-999999"),
    }
    key = key_map.get(sort_by, key_map["revenue"])
    sorted_results = sorted(results, key=key, reverse=True)
    return sorted_results[:limit] if limit else sorted_results


def attribute_sales_report(
    *,
    tenant,
    period,
    attribute_code="size",
    branch=None,
    warehouse=None,
    category=None,
    brand=None,
    product=None,
):
    """
    Aggregates sales performance by a variant attribute dimension
    (e.g. `attribute_code="size"` for Sales by Size, `attribute_code="color"`
    for Sales by Color). Returns units sold, returns, net sales, COGS,
    gross profit, margin %, share of net sales %, and current stock on hand.
    """
    from apps.inventory.models import InventoryBalance
    from apps.products.models import AttributeOption, ProductVariantAttributeValue
    from apps.returns.models import ReturnStatus, SalesReturnLine

    code_lower = (attribute_code or "size").lower()
    matching_codes = ["color", "colour"] if code_lower in ("color", "colour") else [code_lower]

    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse).filter(
        variant__isnull=False,
        variant__attribute_values__attribute__code__in=matching_codes,
    )
    if product is not None:
        lines = lines.filter(product=product)
    if category is not None:
        lines = lines.filter(product__category=category)
    if brand is not None:
        lines = lines.filter(product__brand=brand)

    agg_rows = list(
        lines.values(
            option_code=F("variant__attribute_values__option__code"),
            option_label=F("variant__attribute_values__option__value"),
            sort_order=F("variant__attribute_values__option__sort_order"),
        )
        .annotate(
            units_sold=Sum("quantity"),
            gross_sales=Sum("line_subtotal"),
            discount=Sum("discount_amount"),
            cost=Sum(
                F("quantity") * Coalesce(F("variant__cost_price"), F("product__cost_price")),
                output_field=MONEY,
            ),
        )
    )

    return_qs = SalesReturnLine.objects.filter(
        sales_return__status=ReturnStatus.COMPLETED,
        sales_return__tenant=tenant,
        sales_return__completed_at__date__gte=period.start_date,
        sales_return__completed_at__date__lte=period.end_date,
        sales_order_line__variant__attribute_values__attribute__code__in=matching_codes,
    )
    if branch is not None:
        return_qs = return_qs.filter(sales_return__sales_order__branch=branch)
    if warehouse is not None:
        return_qs = return_qs.filter(sales_return__sales_order__warehouse=warehouse)
    if product is not None:
        return_qs = return_qs.filter(sales_order_line__product=product)
    if category is not None:
        return_qs = return_qs.filter(sales_order_line__product__category=category)
    if brand is not None:
        return_qs = return_qs.filter(sales_order_line__product__brand=brand)

    returns_by_opt = {
        row["opt_code"]: (row["returned"] or Decimal("0"), row["ret_qty"] or Decimal("0"))
        for row in return_qs.values(opt_code=F("sales_order_line__variant__attribute_values__option__code")).annotate(
            returned=Sum("refund_amount"), ret_qty=Sum("quantity")
        )
    }

    balances_qs = InventoryBalance.objects.filter(
        item__product__tenant=tenant,
        item__variant__isnull=False,
        item__variant__attribute_values__attribute__code__in=matching_codes,
        is_active=True,
    )
    if warehouse is not None:
        balances_qs = balances_qs.filter(warehouse=warehouse)
    if branch is not None:
        balances_qs = balances_qs.filter(warehouse__branch=branch)
    if product is not None:
        balances_qs = balances_qs.filter(item__product=product)
    if category is not None:
        balances_qs = balances_qs.filter(item__product__category=category)
    if brand is not None:
        balances_qs = balances_qs.filter(item__product__brand=brand)

    stock_by_opt = {
        row["opt_code"]: row["stock"] or Decimal("0")
        for row in balances_qs.values(opt_code=F("item__variant__attribute_values__option__code")).annotate(
            stock=Sum("on_hand_quantity")
        )
    }

    # Include stocked options even if 0 sales in period so retailers see full size/color curve
    seen_codes = {r["option_code"] for r in agg_rows}
    for opt_code, stock_qty in stock_by_opt.items():
        if opt_code not in seen_codes and stock_qty > 0:
            opt_obj = AttributeOption.objects.filter(
                attribute__tenant=tenant,
                attribute__code__in=matching_codes,
                code=opt_code,
            ).first()
            if opt_obj:
                agg_rows.append(
                    {
                        "option_code": opt_code,
                        "option_label": opt_obj.value,
                        "sort_order": opt_obj.sort_order,
                        "units_sold": Decimal("0"),
                        "gross_sales": Decimal("0"),
                        "discount": Decimal("0"),
                        "cost": Decimal("0"),
                    }
                )

    total_net_sales = Decimal("0")
    intermediate = []
    for r in agg_rows:
        opt_code = r["option_code"]
        ret_amount, ret_qty = returns_by_opt.get(opt_code, (Decimal("0"), Decimal("0")))
        gross = r["gross_sales"] or Decimal("0")
        discount = r["discount"] or Decimal("0")
        net_sales = gross - discount - ret_amount
        cost = r["cost"] or Decimal("0")
        gross_profit = net_sales - cost
        total_net_sales += max(Decimal("0"), net_sales)
        intermediate.append(
            {
                "attribute": "Color" if code_lower in ("color", "colour") else attribute_code.title(),
                "option_code": opt_code,
                "option_label": r["option_label"],
                "sort_order": r["sort_order"] or 0,
                "units_sold": r["units_sold"] or Decimal("0"),
                "return_units": ret_qty,
                "gross_sales": gross,
                "discount": discount,
                "returns": ret_amount,
                "net_sales": net_sales,
                "cost": cost,
                "gross_profit": gross_profit,
                "margin_percent": safe_percentage(gross_profit, net_sales),
                "current_stock": stock_by_opt.get(opt_code, Decimal("0")),
            }
        )

    results = []
    for item in intermediate:
        item.pop("sort_order", None)
        item["sales_share_percent"] = (
            safe_percentage(max(Decimal("0"), item["net_sales"]), total_net_sales)
            if total_net_sales > 0
            else Decimal("0.00")
        )
        results.append(item)

    return sorted(results, key=lambda x: (x["net_sales"], x["units_sold"]), reverse=True)
