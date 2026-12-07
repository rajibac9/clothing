"""
Barcode assignment and printable PDF/preview label generation for
Clothing & Fancy Retail (Phase A section 4.3).

Supports both thermal label rolls (50x25mm, 38x25mm — one label per page
for Zebra/TSC/Xprinter thermal printers) and A4 sticker sheets (24-up
3x8 and 40-up 4x10 grids) using ReportLab's vector Code128 barcode
renderer.
"""

import io
import logging
from decimal import Decimal

from django.db import transaction
from reportlab.graphics.barcode import code128
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from common.exceptions.exceptions import ApplicationError

from ..models import Product, ProductVariant
from .variant import _existing_tenant_barcodes_lower, generate_unique_barcode

logger = logging.getLogger("erpfornepal.products")

LABEL_TEMPLATES = {
    "thermal_50x25": {
        "name": "Thermal Roll 50 × 25 mm (1-up)",
        "mode": "roll",
        "width_mm": 50.0,
        "height_mm": 25.0,
        "cols": 1,
        "rows": 1,
    },
    "thermal_38x25": {
        "name": "Thermal Roll 38 × 25 mm (1-up)",
        "mode": "roll",
        "width_mm": 38.0,
        "height_mm": 25.0,
        "cols": 1,
        "rows": 1,
    },
    "a4_24": {
        "name": "A4 Sticker Sheet — 24 Labels (3 × 8)",
        "mode": "sheet",
        "cols": 3,
        "rows": 8,
        "margin_x_mm": 7.0,
        "margin_y_mm": 12.5,
        "cell_width_mm": 64.0,
        "cell_height_mm": 33.9,
        "gap_x_mm": 2.0,
        "gap_y_mm": 0.0,
    },
    "a4_40": {
        "name": "A4 Sticker Sheet — 40 Labels (4 × 10)",
        "mode": "sheet",
        "cols": 4,
        "rows": 10,
        "margin_x_mm": 8.0,
        "margin_y_mm": 10.0,
        "cell_width_mm": 48.5,
        "cell_height_mm": 27.7,
        "gap_x_mm": 0.0,
        "gap_y_mm": 0.0,
    },
}


def _currency_symbol(tenant) -> str:
    currency = getattr(tenant, "currency", None) or "NPR"
    return str(currency).upper()


def _format_price(amount, currency="NPR") -> str:
    val = Decimal(str(amount or "0")).quantize(Decimal("0.01"))
    return f"{currency} {val:,.2f}"


@transaction.atomic
def assign_missing_barcodes(*, tenant, product=None, variant_ids=None):
    """
    Generates and saves tenant-unique 13-digit barcodes for any specified
    variants (or all variants of `product`, or `product` itself if simple)
    that currently have a blank barcode.
    """
    taken = _existing_tenant_barcodes_lower(tenant)
    seq_base = ProductVariant.objects.filter(product__tenant=tenant).count() + 1

    variants_qs = ProductVariant.objects.filter(product__tenant=tenant).select_related("product")
    if product is not None:
        variants_qs = variants_qs.filter(product=product)
    if variant_ids:
        variants_qs = variants_qs.filter(public_id__in=variant_ids)

    updated_variants = []
    for idx, variant in enumerate(variants_qs):
        if not variant.barcode:
            variant.barcode = generate_unique_barcode(
                tenant=tenant, seed_number=seq_base + idx, taken_barcodes=taken
            )
            variant.save(update_fields=["barcode", "updated_at"])
            updated_variants.append(variant)

    updated_product = False
    if product is not None and not product.barcode and not product.variants.exists():
        product.barcode = generate_unique_barcode(
            tenant=tenant, seed_number=seq_base + 999, taken_barcodes=taken
        )
        product.save(update_fields=["barcode", "updated_at"])
        updated_product = True

    logger.info(
        "products.barcodes_assigned",
        extra={
            "tenant_id": tenant.pk,
            "variants_updated": len(updated_variants),
            "product_updated": updated_product,
        },
    )
    return {
        "updated_variants_count": len(updated_variants),
        "updated_product": updated_product,
        "variants": [
            {"id": str(v.public_id), "sku": v.sku, "barcode": v.barcode} for v in updated_variants
        ],
    }


@transaction.atomic
def build_barcode_label_items(*, tenant, items, auto_assign_missing=True):
    """
    Resolves requested variant/product label specifications into normalized
    label dicts. Automatically assigns barcodes if `auto_assign_missing=True`.
    """
    if not items:
        raise ApplicationError("Provide at least one product or variant to print barcode labels.")

    currency = _currency_symbol(tenant)
    store_name = tenant.name or "Retail Store"
    taken = _existing_tenant_barcodes_lower(tenant)
    seq_base = ProductVariant.objects.filter(product__tenant=tenant).count() + 1

    resolved = []
    total_labels = 0

    for idx, spec in enumerate(items):
        qty = int(spec.get("quantity", 1) or 1)
        if qty <= 0:
            continue
        if qty > 500:
            raise ApplicationError("Label quantity per item cannot exceed 500 in a single print job.")

        variant_id = spec.get("variant_id")
        product_id = spec.get("product_id")

        if variant_id:
            variant = (
                ProductVariant.objects.filter(product__tenant=tenant, public_id=variant_id)
                .select_related("product")
                .prefetch_related("attribute_values__attribute", "attribute_values__option")
                .first()
            )
            if variant is None:
                raise ApplicationError("One or more selected variants do not belong to this tenant.")
            if not variant.barcode:
                if auto_assign_missing:
                    variant.barcode = generate_unique_barcode(
                        tenant=tenant, seed_number=seq_base + idx, taken_barcodes=taken
                    )
                    variant.save(update_fields=["barcode", "updated_at"])
                else:
                    raise ApplicationError(f"Variant '{variant.sku}' does not have a barcode assigned.")

            attrs = [
                f"{av.attribute.name}: {av.option.value}"
                for av in sorted(
                    variant.attribute_values.all(),
                    key=lambda av: (0 if av.attribute.code == "size" else 1, av.attribute.code),
                )
            ]
            attr_short = " / ".join(av.option.value for av in variant.attribute_values.all())
            price = variant.effective_selling_price
            resolved.append(
                {
                    "variant_id": str(variant.public_id),
                    "product_id": str(variant.product.public_id),
                    "store_name": store_name,
                    "product_name": variant.product.name,
                    "variant_label": " | ".join(attrs) if attrs else attr_short,
                    "variant_short": attr_short,
                    "sku": variant.sku,
                    "barcode": variant.barcode,
                    "selling_price": str(price),
                    "price_display": _format_price(price, currency),
                    "quantity": qty,
                }
            )
            total_labels += qty
        elif product_id:
            product = Product.objects.filter(tenant=tenant, public_id=product_id).first()
            if product is None:
                raise ApplicationError("One or more selected products do not belong to this tenant.")
            if not product.barcode:
                if auto_assign_missing:
                    product.barcode = generate_unique_barcode(
                        tenant=tenant, seed_number=seq_base + idx + 500, taken_barcodes=taken
                    )
                    product.save(update_fields=["barcode", "updated_at"])
                else:
                    raise ApplicationError(f"Product '{product.sku}' does not have a barcode assigned.")

            resolved.append(
                {
                    "variant_id": None,
                    "product_id": str(product.public_id),
                    "store_name": store_name,
                    "product_name": product.name,
                    "variant_label": "",
                    "variant_short": "",
                    "sku": product.sku,
                    "barcode": product.barcode,
                    "selling_price": str(product.selling_price),
                    "price_display": _format_price(product.selling_price, currency),
                    "quantity": qty,
                }
            )
            total_labels += qty
        else:
            raise ApplicationError("Each label item must specify either variant_id or product_id.")

    if not resolved:
        raise ApplicationError("Total label quantity must be at least 1.")
    if total_labels > 1000:
        raise ApplicationError("Cannot generate more than 1,000 labels in a single PDF.")

    return resolved


def _draw_single_label(
    c: canvas.Canvas,
    *,
    x: float,
    y: float,
    width: float,
    height: float,
    item: dict,
    include_store_name: bool = True,
    include_price: bool = True,
    include_sku: bool = True,
    include_attributes: bool = True,
    draw_border: bool = False,
):
    """Draws a single retail barcode label inside the bounding box (x, y, width, height)."""
    pad_x = 2.0 * mm
    pad_top = 1.8 * mm
    cx = x + width / 2.0

    if draw_border:
        c.saveState()
        c.setStrokeColor(colors.HexColor("#E2E8F0"))
        c.setLineWidth(0.4)
        c.rect(x + 0.5 * mm, y + 0.5 * mm, width - 1.0 * mm, height - 1.0 * mm, stroke=1, fill=0)
        c.restoreState()

    cursor_y = y + height - pad_top - 2.2 * mm
    c.setFillColor(colors.black)

    if include_store_name and item.get("store_name"):
        c.setFont("Helvetica-Bold", 6.0)
        c.drawCentredString(cx, cursor_y, str(item["store_name"])[:28].upper())
        cursor_y -= 2.7 * mm

    c.setFont("Helvetica-Bold", 7.0)
    prod_name = str(item.get("product_name") or "")[:26]
    c.drawCentredString(cx, cursor_y, prod_name)
    cursor_y -= 2.7 * mm

    meta_parts = []
    if include_attributes and item.get("variant_short"):
        meta_parts.append(str(item["variant_short"]))
    if include_sku and item.get("sku"):
        meta_parts.append(str(item["sku"]))
    if meta_parts:
        c.setFont("Helvetica", 5.8)
        c.drawCentredString(cx, cursor_y, " • ".join(meta_parts)[:34])
        cursor_y -= 2.4 * mm

    # Reserve bottom area for human-readable barcode text + optional price
    bottom_needed = (3.4 * mm if include_price else 0.0) + 2.8 * mm + 1.5 * mm
    bar_height = max(5.5 * mm, min(9.5 * mm, cursor_y - (y + bottom_needed)))

    barcode_val = str(item["barcode"])
    max_bar_width = width - 2 * pad_x
    bc = code128.Code128(barcode_val, barHeight=bar_height, barWidth=0.26 * mm, humanReadable=False)
    if bc.width > max_bar_width and bc.width > 0:
        scale_w = (max_bar_width / bc.width) * 0.26 * mm
        bc = code128.Code128(barcode_val, barHeight=bar_height, barWidth=max(0.16 * mm, scale_w), humanReadable=False)

    bc_x = cx - (bc.width / 2.0)
    bc_y = cursor_y - bar_height
    bc.drawOn(c, bc_x, bc_y)

    text_y = bc_y - 2.4 * mm
    c.setFont("Helvetica", 6.0)
    c.drawCentredString(cx, text_y, barcode_val)

    if include_price and item.get("price_display"):
        price_y = text_y - 3.0 * mm
        c.setFont("Helvetica-Bold", 7.2)
        c.drawCentredString(cx, max(y + 1.2 * mm, price_y), str(item["price_display"]))


def render_barcode_labels_pdf(
    *,
    label_items: list[dict],
    template: str = "thermal_50x25",
    include_store_name: bool = True,
    include_price: bool = True,
    include_sku: bool = True,
    include_attributes: bool = True,
) -> bytes:
    """
    Renders a print-ready PDF byte stream containing all expanded labels
    according to the chosen template (`thermal_50x25`, `thermal_38x25`,
    `a4_24`, or `a4_40`).
    """
    tpl = LABEL_TEMPLATES.get(template)
    if tpl is None:
        raise ApplicationError(f"Unsupported barcode label template '{template}'.")

    expanded = []
    for item in label_items:
        qty = int(item.get("quantity", 1) or 1)
        for _ in range(qty):
            expanded.append(item)

    buffer = io.BytesIO()

    if tpl["mode"] == "roll":
        page_w = tpl["width_mm"] * mm
        page_h = tpl["height_mm"] * mm
        c = canvas.Canvas(buffer, pagesize=(page_w, page_h))
        for idx, item in enumerate(expanded):
            if idx > 0:
                c.showPage()
            _draw_single_label(
                c,
                x=0,
                y=0,
                width=page_w,
                height=page_h,
                item=item,
                include_store_name=include_store_name,
                include_price=include_price,
                include_sku=include_sku,
                include_attributes=include_attributes,
                draw_border=False,
            )
        c.save()
        return buffer.getvalue()

    # Sheet mode (A4 multi-up)
    page_w, page_h = A4
    c = canvas.Canvas(buffer, pagesize=A4)
    cols = tpl["cols"]
    rows = tpl["rows"]
    per_page = cols * rows
    margin_x = tpl["margin_x_mm"] * mm
    margin_y = tpl["margin_y_mm"] * mm
    cell_w = tpl["cell_width_mm"] * mm
    cell_h = tpl["cell_height_mm"] * mm
    gap_x = tpl["gap_x_mm"] * mm
    gap_y = tpl["gap_y_mm"] * mm

    for idx, item in enumerate(expanded):
        pos = idx % per_page
        if idx > 0 and pos == 0:
            c.showPage()
        row = pos // cols
        col = pos % cols
        cell_x = margin_x + col * (cell_w + gap_x)
        cell_y = page_h - margin_y - (row + 1) * cell_h - row * gap_y
        _draw_single_label(
            c,
            x=cell_x,
            y=cell_y,
            width=cell_w,
            height=cell_h,
            item=item,
            include_store_name=include_store_name,
            include_price=include_price,
            include_sku=include_sku,
            include_attributes=include_attributes,
            draw_border=True,
        )

    c.save()
    return buffer.getvalue()
