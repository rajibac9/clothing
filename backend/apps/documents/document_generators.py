"""
PDF generation (spec sections 35-42). Every generator here is a THIN
renderer over data an earlier phase's own model/service ALREADY computed
— `SalesOrder.total_amount`, `PurchaseOrderLine.line_total`,
`SalesReturn.total_refund_amount`, ... — never a second calculation of a
subtotal/tax/discount/total (spec section 37's own "use the existing
sales/tax/payment models", Development Rule 67's continuation from
Phase 21).

NUMBERING (spec section 41): every generated document's own "number" is
the SOURCE record's own already-assigned number (`order_number`/
`po_number`/`return_number`) — this module never calls a numbering
sequence of its own.

LOCALIZATION (spec section 44): every user-visible label below is a
single dict (`_LABELS`) rather than scattered inline strings — the one
place a future translation pass touches.
"""

import io
from decimal import Decimal

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

_LABELS = {
    "en": {
        "invoice": "INVOICE",
        "receipt": "SALES RECEIPT",
        "purchase_order": "PURCHASE ORDER",
        "credit_note": "CREDIT NOTE",
        "date": "Date",
        "customer": "Customer",
        "bill_to": "BILL TO",
        "invoice_details": "INVOICE DETAILS",
        "supplier": "Supplier",
        "branch": "Branch",
        "warehouse": "Warehouse",
        "reference": "Reference",
        "product": "Item / Description",
        "qty": "Qty",
        "unit_price": "Unit Price",
        "discount": "Discount",
        "tax": "Tax",
        "shipping": "Shipping",
        "line_total": "Amount",
        "subtotal": "Subtotal",
        "total": "Grand Total",
        "payment_method": "Payment Method",
        "expected_delivery": "Expected Delivery",
        "notes": "Notes",
        "terms": "Terms & Conditions",
        "reason": "Reason",
        "original_order": "Original Order",
        "refund_amount": "Refund Amount",
        "amount_paid": "Amount Paid",
        "balance_due": "Balance Due",
    }
}

# Boutique Luxury Retail Palette
_NAVY = colors.HexColor("#0F172A")
_SLATE_800 = colors.HexColor("#1E293B")
_SLATE_600 = colors.HexColor("#475569")
_SLATE_400 = colors.HexColor("#94A3B8")
_SLATE_200 = colors.HexColor("#E2E8F0")
_SLATE_100 = colors.HexColor("#F1F5F9")
_SLATE_50 = colors.HexColor("#F8FAFC")
_ACCENT = colors.HexColor("#4F46E5")
_EMERALD = colors.HexColor("#047857")
_EMERALD_BG = colors.HexColor("#ECFDF5")
_AMBER = colors.HexColor("#B45309")
_AMBER_BG = colors.HexColor("#FFFBEB")
_WHITE = colors.white


def _labels(language="en"):
    return _LABELS.get(language, _LABELS["en"])


def _money(amount, currency):
    return f"{currency} {Decimal(amount or 0):,.2f}"


def _clean_qty(value):
    d = Decimal(value or 0)
    if d == d.to_integral():
        return str(int(d))
    return f"{d.normalize():f}"


def _wrap_text(text, font_name, font_size, max_width):
    """Simple word-wrapper that never overflows `max_width`."""
    if not text:
        return []
    words = str(text).split()
    lines = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            # If a single word exceeds max_width, hard-truncate safely
            if stringWidth(word, font_name, font_size) > max_width:
                trimmed = word
                while trimmed and stringWidth(trimmed + "…", font_name, font_size) > max_width:
                    trimmed = trimmed[:-1]
                current = (trimmed + "…") if trimmed else word[:8]
            else:
                current = word
    if current:
        lines.append(current)
    return lines


def _business_contact_lines(tenant, business):
    lines = []
    if business is not None:
        address_parts = [business.address_line_1, business.address_line_2, business.city, business.state_province]
        address = ", ".join(p for p in address_parts if p)
        if address:
            lines.append(address)
        if business.tax_number:
            lines.append(f"PAN / Tax No: {business.tax_number}")
    contact_parts = []
    if tenant.phone:
        contact_parts.append(f"Tel: {tenant.phone}")
    if tenant.email:
        contact_parts.append(tenant.email)
    if contact_parts:
        lines.append("  |  ".join(contact_parts))
    return lines


def _business_header(tenant, business):
    lines = [tenant.name]
    lines.extend(_business_contact_lines(tenant, business))
    return lines


class _DocumentCanvas:
    """Layout helper for PO & Credit Note PDFs."""

    def __init__(self, page_size=A4, margin=18 * mm):
        self.buffer = io.BytesIO()
        self.PAGE_SIZE = page_size
        self.MARGIN = margin
        self.c = canvas.Canvas(self.buffer, pagesize=self.PAGE_SIZE)
        self.width, self.height = self.PAGE_SIZE
        self.y = self.height - self.MARGIN

    def line(self, text, *, size=10, bold=False, gap=14, x=None):
        self.c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        self.c.drawString(x if x is not None else self.MARGIN, self.y, text)
        self.y -= gap

    def right(self, text, *, size=10, bold=False, gap=14):
        self.c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        self.c.drawRightString(self.width - self.MARGIN, self.y, text)
        self.y -= gap

    def rule(self, gap=8):
        self.y -= 4
        self.c.setStrokeColor(colors.grey)
        self.c.line(self.MARGIN, self.y, self.width - self.MARGIN, self.y)
        self.y -= gap

    def space(self, amount=10):
        self.y -= amount

    def table_row(self, columns, x_positions, *, bold=False, size=9):
        self.c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        for text, x in zip(columns, x_positions):
            self.c.drawString(x, self.y, str(text))
        self.y -= 13

    def finish(self):
        self.c.showPage()
        self.c.save()
        return self.buffer.getvalue()


def generate_invoice_pdf(*, sales_order, tenant, business, language="en", document_settings=None):
    """Boutique-grade A4 Sales Invoice / Bill PDF.

    Respects every optional `document_settings` toggle (`show_customer_address`,
    `show_tax`, `show_discount`, `show_sku`, `invoice_footer_text`,
    `invoice_terms_text`) while never recomputing server-owned totals.
    """
    labels = _labels(language)
    show_customer_address = document_settings is None or document_settings.show_customer_address
    show_tax = document_settings is None or document_settings.show_tax
    show_discount = document_settings is None or document_settings.show_discount
    show_sku = document_settings is None or document_settings.show_sku
    footer_text = document_settings.invoice_footer_text if document_settings else ""
    terms_text = document_settings.invoice_terms_text if document_settings else ""

    buffer = io.BytesIO()
    width, height = A4
    margin = 16 * mm
    content_w = width - 2 * margin
    c = canvas.Canvas(buffer, pagesize=A4)
    c.setTitle(f"Invoice {sales_order.order_number} - {tenant.name}")

    page_num = 1

    def draw_footer():
        c.saveState()
        c.setStrokeColor(_SLATE_200)
        c.setLineWidth(0.75)
        c.line(margin, 16 * mm, width - margin, 16 * mm)
        c.setFont("Helvetica", 7.5)
        c.setFillColor(_SLATE_400)
        footer_left = footer_text.strip() if footer_text else f"Thank you for shopping with {tenant.name}!"
        c.drawString(margin, 11.5 * mm, footer_left[:100])
        c.drawRightString(width - margin, 11.5 * mm, f"Page {page_num}")
        c.restoreState()

    def draw_header_banner():
        banner_h = 34 * mm
        # Deep luxury navy header
        c.setFillColor(_NAVY)
        c.rect(0, height - banner_h, width, banner_h, stroke=0, fill=1)
        # Subtle indigo accent strip along the bottom edge of header
        c.setFillColor(_ACCENT)
        c.rect(0, height - banner_h, width, 1.4 * mm, stroke=0, fill=1)

        # Left: Brand / Store Name & Contact
        c.setFillColor(_WHITE)
        c.setFont("Helvetica-Bold", 18)
        c.drawString(margin, height - 13 * mm, (tenant.name or "Store")[:42])

        c.setFillColor(colors.HexColor("#CBD5E1"))
        c.setFont("Helvetica", 8.5)
        info_y = height - 19 * mm
        for line in _business_contact_lines(tenant, business)[:3]:
            c.drawString(margin, info_y, line[:72])
            info_y -= 4.2 * mm

        # Right: INVOICE title + Order Number pill
        c.setFillColor(_WHITE)
        c.setFont("Helvetica-Bold", 20)
        c.drawRightString(width - margin, height - 13.5 * mm, labels["invoice"])

        order_badge = f"#{sales_order.order_number}"
        c.setFont("Helvetica-Bold", 9.5)
        badge_w = stringWidth(order_badge, "Helvetica-Bold", 9.5) + 10 * mm
        c.setFillColor(_SLATE_800)
        c.roundRect(width - margin - badge_w, height - 23 * mm, badge_w, 6.5 * mm, 2 * mm, stroke=0, fill=1)
        c.setFillColor(_WHITE)
        c.drawCentredString(width - margin - badge_w / 2, height - 21 * mm, order_badge)

        c.setFillColor(colors.HexColor("#94A3B8"))
        c.setFont("Helvetica", 8)
        c.drawRightString(width - margin, height - 28.5 * mm, f"{labels['date']}: {sales_order.order_date.strftime('%d %b %Y')}")

        return height - banner_h - 8 * mm

    y = draw_header_banner()

    # ------------------------------------------------------------------
    # Two-Column Metadata Cards (Bill To | Invoice Details)
    # ------------------------------------------------------------------
    card_gap = 6 * mm
    left_card_w = content_w * 0.54
    right_card_w = content_w - left_card_w - card_gap
    card_h = 30 * mm
    card_bottom = y - card_h

    # Left Card: Bill To
    c.setFillColor(_SLATE_50)
    c.setStrokeColor(_SLATE_200)
    c.setLineWidth(0.75)
    c.roundRect(margin, card_bottom, left_card_w, card_h, 2.5 * mm, stroke=1, fill=1)

    c.setFont("Helvetica-Bold", 7.5)
    c.setFillColor(_ACCENT)
    c.drawString(margin + 4 * mm, y - 5.5 * mm, labels["bill_to"])

    customer_name = sales_order.customer_name_snapshot or "Walk-in Customer"
    c.setFont("Helvetica-Bold", 11)
    c.setFillColor(_NAVY)
    c.drawString(margin + 4 * mm, y - 11.5 * mm, customer_name[:42])

    cust_y = y - 16.5 * mm
    c.setFont("Helvetica", 8.5)
    c.setFillColor(_SLATE_600)
    if getattr(sales_order, "customer_phone_snapshot", ""):
        c.drawString(margin + 4 * mm, cust_y, f"Phone: {sales_order.customer_phone_snapshot}")
        cust_y -= 4.2 * mm
    if getattr(sales_order, "customer_email_snapshot", ""):
        c.drawString(margin + 4 * mm, cust_y, f"Email: {sales_order.customer_email_snapshot}")
        cust_y -= 4.2 * mm
    if show_customer_address and sales_order.billing_address_snapshot:
        address = sales_order.billing_address_snapshot
        address_line = ", ".join(str(v) for v in address.values() if v)
        if address_line:
            for wline in _wrap_text(address_line, "Helvetica", 8, left_card_w - 8 * mm)[:2]:
                c.drawString(margin + 4 * mm, cust_y, wline)
                cust_y -= 3.8 * mm

    # Right Card: Invoice Details
    right_x = margin + left_card_w + card_gap
    c.setFillColor(_SLATE_50)
    c.setStrokeColor(_SLATE_200)
    c.roundRect(right_x, card_bottom, right_card_w, card_h, 2.5 * mm, stroke=1, fill=1)

    c.setFont("Helvetica-Bold", 7.5)
    c.setFillColor(_ACCENT)
    c.drawString(right_x + 4 * mm, y - 5.5 * mm, labels["invoice_details"])

    detail_rows = [
        ("Invoice #", sales_order.order_number),
        (labels["date"], sales_order.order_date.strftime("%d %b %Y")),
    ]
    if sales_order.branch_id:
        detail_rows.append((labels["branch"], sales_order.branch.name))
    if getattr(sales_order, "customer_reference", ""):
        detail_rows.append((labels["reference"], sales_order.customer_reference[:22]))
    else:
        detail_rows.append(("Status", sales_order.status.replace("_", " ").title()))

    det_y = y - 11.2 * mm
    for k, v in detail_rows[:4]:
        c.setFont("Helvetica", 8)
        c.setFillColor(_SLATE_400)
        c.drawString(right_x + 4 * mm, det_y, k)
        c.setFont("Helvetica-Bold", 8.5)
        c.setFillColor(_NAVY)
        c.drawRightString(right_x + right_card_w - 4 * mm, det_y, str(v)[:26])
        det_y -= 4.8 * mm

    y = card_bottom - 8 * mm

    # ------------------------------------------------------------------
    # Line Items Table
    # ------------------------------------------------------------------
    col_num = margin + 3 * mm
    col_item = margin + 11 * mm
    col_qty_r = margin + 106 * mm
    col_price_r = margin + 131 * mm
    col_disc_r = margin + 153 * mm
    col_total_r = width - margin - 3 * mm
    item_col_w = 82 * mm

    def draw_table_header(curr_y):
        hdr_h = 8.5 * mm
        c.setFillColor(_SLATE_800)
        c.roundRect(margin, curr_y - hdr_h, content_w, hdr_h, 1.5 * mm, stroke=0, fill=1)
        c.setFillColor(_WHITE)
        c.setFont("Helvetica-Bold", 8)
        ty = curr_y - 5.7 * mm
        c.drawString(col_num, ty, "#")
        c.drawString(col_item, ty, labels["product"].upper())
        c.drawRightString(col_qty_r, ty, labels["qty"].upper())
        c.drawRightString(col_price_r, ty, labels["unit_price"].upper())
        if show_discount:
            c.drawRightString(col_disc_r, ty, labels["discount"].upper())
        c.drawRightString(col_total_r, ty, labels["line_total"].upper())
        return curr_y - hdr_h - 1 * mm

    y = draw_table_header(y)

    lines_list = list(sales_order.lines.all())
    for idx, sales_line in enumerate(lines_list, start=1):
        base_name = sales_line.product_name_snapshot or str(sales_line.product)
        sku_text = sales_line.sku_snapshot if (show_sku and sales_line.sku_snapshot) else ""

        wrapped_name = _wrap_text(base_name, "Helvetica-Bold", 8.8, item_col_w)[:2]
        row_h = (len(wrapped_name) * 4.2 * mm) + (3.8 * mm if sku_text else 0) + 4.5 * mm
        row_h = max(row_h, 9.5 * mm)

        # Page break if needed
        if y - row_h < 32 * mm:
            draw_footer()
            c.showPage()
            page_num += 1
            y = height - margin
            y = draw_table_header(y)

        # Zebra background
        if idx % 2 == 0:
            c.setFillColor(_SLATE_50)
            c.rect(margin, y - row_h, content_w, row_h, stroke=0, fill=1)

        # Row bottom hairline
        c.setStrokeColor(_SLATE_100)
        c.setLineWidth(0.5)
        c.line(margin, y - row_h, width - margin, y - row_h)

        text_y = y - 5.2 * mm
        c.setFont("Helvetica", 8.5)
        c.setFillColor(_SLATE_400)
        c.drawString(col_num, text_y, str(idx))

        c.setFont("Helvetica-Bold", 8.8)
        c.setFillColor(_NAVY)
        name_y = text_y
        for nline in wrapped_name:
            c.drawString(col_item, name_y, nline)
            name_y -= 4.0 * mm

        if sku_text:
            c.setFont("Helvetica", 7.5)
            c.setFillColor(_SLATE_400)
            c.drawString(col_item, name_y + 0.4 * mm, f"SKU: {sku_text}")

        c.setFont("Helvetica", 8.8)
        c.setFillColor(_SLATE_800)
        c.drawRightString(col_qty_r, text_y, _clean_qty(sales_line.quantity))
        c.drawRightString(col_price_r, text_y, _money(sales_line.unit_price, sales_order.currency))
        if show_discount:
            disc_val = Decimal(sales_line.discount_amount or 0)
            c.setFillColor(_EMERALD if disc_val > 0 else _SLATE_400)
            c.drawRightString(
                col_disc_r,
                text_y,
                f"-{_money(disc_val, sales_order.currency)}" if disc_val > 0 else "—",
            )
        c.setFont("Helvetica-Bold", 8.8)
        c.setFillColor(_NAVY)
        c.drawRightString(col_total_r, text_y, _money(sales_line.line_total, sales_order.currency))

        y -= row_h

    y -= 6 * mm

    # Ensure enough room for Totals + Notes + Signature
    if y < 65 * mm:
        draw_footer()
        c.showPage()
        page_num += 1
        y = height - margin

    # ------------------------------------------------------------------
    # Bottom Split: Left (Payment Info & Notes) | Right (Totals Card)
    # ------------------------------------------------------------------
    totals_w = 74 * mm
    totals_x = width - margin - totals_w
    notes_w = content_w - totals_w - 8 * mm

    # Build Totals rows
    total_rows = [(labels["subtotal"], _money(sales_order.subtotal, sales_order.currency), _SLATE_800)]
    if show_discount and Decimal(sales_order.discount_amount or 0) > 0:
        total_rows.append((labels["discount"], f"- {_money(sales_order.discount_amount, sales_order.currency)}", _EMERALD))
    if show_tax and Decimal(sales_order.tax_amount or 0) > 0:
        total_rows.append((labels["tax"], _money(sales_order.tax_amount, sales_order.currency), _SLATE_800))
    if Decimal(getattr(sales_order, "shipping_amount", 0) or 0) > 0:
        total_rows.append((labels["shipping"], _money(sales_order.shipping_amount, sales_order.currency), _SLATE_800))

    summary_h = len(total_rows) * 6.2 * mm + 15 * mm
    summary_bottom = y - summary_h

    # Totals Card Container
    c.setFillColor(_SLATE_50)
    c.setStrokeColor(_SLATE_200)
    c.setLineWidth(0.75)
    c.roundRect(totals_x, summary_bottom, totals_w, summary_h, 2.5 * mm, stroke=1, fill=1)

    ty = y - 6 * mm
    for label, val, val_color in total_rows:
        c.setFont("Helvetica", 8.5)
        c.setFillColor(_SLATE_600)
        c.drawString(totals_x + 4 * mm, ty, label)
        c.setFont("Helvetica-Bold", 8.8)
        c.setFillColor(val_color)
        c.drawRightString(totals_x + totals_w - 4 * mm, ty, val)
        ty -= 6.2 * mm

    # Grand Total dark accent strip
    gt_h = 10 * mm
    c.setFillColor(_NAVY)
    c.roundRect(totals_x, summary_bottom, totals_w, gt_h, 2 * mm, stroke=0, fill=1)
    c.setFillColor(_WHITE)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(totals_x + 4 * mm, summary_bottom + 3.4 * mm, labels["total"].upper())
    c.setFont("Helvetica-Bold", 11)
    c.drawRightString(totals_x + totals_w - 4 * mm, summary_bottom + 3.4 * mm, _money(sales_order.total_amount, sales_order.currency))

    # Left side: Payment Status + Order Notes + Terms
    left_y = y - 2 * mm
    payment = getattr(sales_order, "payment", None)
    if payment is not None:
        paid_amt = Decimal(payment.amount_paid or 0)
        total_amt = Decimal(sales_order.total_amount or 0)
        due_amt = max(Decimal("0"), total_amt - paid_amt)
        is_paid = due_amt <= 0 and paid_amt > 0

        badge_bg = _EMERALD_BG if is_paid else _AMBER_BG
        badge_fg = _EMERALD if is_paid else _AMBER
        badge_text = "PAID IN FULL" if is_paid else f"BALANCE DUE: {_money(due_amt, sales_order.currency)}"
        bw = stringWidth(badge_text, "Helvetica-Bold", 8) + 8 * mm
        c.setFillColor(badge_bg)
        c.roundRect(margin, left_y - 5.5 * mm, bw, 6 * mm, 1.5 * mm, stroke=0, fill=1)
        c.setFillColor(badge_fg)
        c.setFont("Helvetica-Bold", 8)
        c.drawString(margin + 4 * mm, left_y - 3.6 * mm, badge_text)
        left_y -= 9.5 * mm

        method_names = ", ".join(t.payment_method.name for t in payment.transactions.filter(status="success"))
        if method_names:
            c.setFont("Helvetica", 8)
            c.setFillColor(_SLATE_600)
            c.drawString(margin, left_y, f"{labels['payment_method']}: {method_names}")
            left_y -= 5 * mm

    if getattr(sales_order, "notes", ""):
        c.setFont("Helvetica-Bold", 8)
        c.setFillColor(_NAVY)
        c.drawString(margin, left_y, labels["notes"])
        left_y -= 4.2 * mm
        c.setFont("Helvetica", 8)
        c.setFillColor(_SLATE_600)
        for nline in _wrap_text(sales_order.notes, "Helvetica", 8, notes_w)[:3]:
            c.drawString(margin, left_y, nline)
            left_y -= 3.8 * mm
        left_y -= 2 * mm

    if terms_text:
        c.setFont("Helvetica-Bold", 7.5)
        c.setFillColor(_SLATE_600)
        c.drawString(margin, left_y, labels["terms"])
        left_y -= 3.8 * mm
        c.setFont("Helvetica", 7.2)
        c.setFillColor(_SLATE_400)
        for tline in _wrap_text(terms_text, "Helvetica", 7.2, notes_w)[:3]:
            c.drawString(margin, left_y, tline)
            left_y -= 3.4 * mm

    # Signature Line near bottom right
    sig_y = min(summary_bottom, left_y) - 14 * mm
    if sig_y > 24 * mm:
        c.setStrokeColor(_SLATE_400)
        c.setLineWidth(0.6)
        c.line(width - margin - 52 * mm, sig_y, width - margin, sig_y)
        c.setFont("Helvetica", 7.5)
        c.setFillColor(_SLATE_400)
        c.drawCentredString(width - margin - 26 * mm, sig_y - 4 * mm, "Authorized Signature")

    draw_footer()
    c.showPage()
    c.save()
    return buffer.getvalue()


def generate_receipt_pdf(*, sales_order, tenant, business, language="en", document_settings=None):
    """Crisp 80mm boutique thermal POS receipt."""
    labels = _labels(language)
    show_tax = document_settings is None or document_settings.show_tax
    show_payment_method = document_settings is None or document_settings.show_payment_method
    footer_text = document_settings.receipt_footer_text if document_settings else ""

    width = 80 * mm
    margin = 4.5 * mm
    content_w = width - 2 * margin
    lines_list = list(sales_order.lines.all())
    # Dynamic height so receipt never clips or leaves huge blank tail
    est_height = max(140 * mm, (95 + len(lines_list) * 14) * mm)

    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=(width, est_height))
    c.setTitle(f"Receipt {sales_order.order_number} - {tenant.name}")
    y = est_height - 7 * mm

    def dashed_rule(curr_y, gap=4 * mm):
        c.saveState()
        c.setStrokeColor(_SLATE_400)
        c.setLineWidth(0.5)
        c.setDash(2, 2)
        c.line(margin, curr_y, width - margin, curr_y)
        c.restoreState()
        return curr_y - gap

    # Centered Store Header
    c.setFillColor(_NAVY)
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(width / 2, y, (tenant.name or "Store")[:28])
    y -= 4.5 * mm

    c.setFillColor(_SLATE_600)
    c.setFont("Helvetica", 7.2)
    for info in _business_contact_lines(tenant, business)[:3]:
        for wrapped in _wrap_text(info, "Helvetica", 7.2, content_w)[:2]:
            c.drawCentredString(width / 2, y, wrapped)
            y -= 3.3 * mm

    y -= 1.5 * mm
    # Receipt Badge
    c.setFillColor(_NAVY)
    c.roundRect(margin + 12 * mm, y - 4.5 * mm, content_w - 24 * mm, 5.5 * mm, 1.5 * mm, stroke=0, fill=1)
    c.setFillColor(_WHITE)
    c.setFont("Helvetica-Bold", 8)
    c.drawCentredString(width / 2, y - 2.8 * mm, labels["receipt"])
    y -= 8.5 * mm

    # Meta info
    c.setFillColor(_SLATE_800)
    c.setFont("Helvetica-Bold", 7.8)
    c.drawString(margin, y, f"Bill #: {sales_order.order_number}")
    c.setFont("Helvetica", 7.5)
    c.drawRightString(width - margin, y, sales_order.order_date.strftime("%d %b %Y"))
    y -= 4 * mm
    c.setFillColor(_SLATE_600)
    c.drawString(margin, y, f"Customer: {(sales_order.customer_name_snapshot or 'Walk-in')[:28]}")
    y -= 4 * mm
    if sales_order.branch_id:
        c.drawString(margin, y, f"Branch: {sales_order.branch.name[:28]}")
        y -= 4 * mm

    y = dashed_rule(y)

    # Items
    for sales_line in lines_list:
        item_name = sales_line.product_name_snapshot or str(sales_line.product)
        c.setFont("Helvetica-Bold", 7.8)
        c.setFillColor(_NAVY)
        for wline in _wrap_text(item_name, "Helvetica-Bold", 7.8, content_w)[:2]:
            c.drawString(margin, y, wline)
            y -= 3.5 * mm

        c.setFont("Helvetica", 7.3)
        c.setFillColor(_SLATE_600)
        c.drawString(margin + 1 * mm, y, f"{_clean_qty(sales_line.quantity)} x {_money(sales_line.unit_price, sales_order.currency)}")
        c.setFont("Helvetica-Bold", 7.8)
        c.setFillColor(_NAVY)
        c.drawRightString(width - margin, y, _money(sales_line.line_total, sales_order.currency))
        y -= 4.8 * mm

    y = dashed_rule(y)

    # Totals
    c.setFont("Helvetica", 7.8)
    c.setFillColor(_SLATE_600)
    c.drawString(margin, y, labels["subtotal"])
    c.drawRightString(width - margin, y, _money(sales_order.subtotal, sales_order.currency))
    y -= 3.8 * mm

    if Decimal(sales_order.discount_amount or 0) > 0:
        c.setFillColor(_EMERALD)
        c.drawString(margin, y, labels["discount"])
        c.drawRightString(width - margin, y, f"- {_money(sales_order.discount_amount, sales_order.currency)}")
        y -= 3.8 * mm

    if show_tax and Decimal(sales_order.tax_amount or 0) > 0:
        c.setFillColor(_SLATE_600)
        c.drawString(margin, y, labels["tax"])
        c.drawRightString(width - margin, y, _money(sales_order.tax_amount, sales_order.currency))
        y -= 3.8 * mm

    y -= 1 * mm
    c.setFillColor(_SLATE_100)
    c.roundRect(margin, y - 5.5 * mm, content_w, 7 * mm, 1.5 * mm, stroke=0, fill=1)
    c.setFillColor(_NAVY)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(margin + 2 * mm, y - 3.3 * mm, labels["total"].upper())
    c.drawRightString(width - margin - 2 * mm, y - 3.3 * mm, _money(sales_order.total_amount, sales_order.currency))
    y -= 9.5 * mm

    payment = getattr(sales_order, "payment", None)
    if payment is not None:
        c.setFont("Helvetica", 7.5)
        c.setFillColor(_SLATE_600)
        c.drawString(margin, y, labels["amount_paid"])
        c.drawRightString(width - margin, y, _money(payment.amount_paid, payment.currency))
        y -= 3.8 * mm
        if show_payment_method:
            method_names = ", ".join(t.payment_method.name for t in payment.transactions.filter(status="success"))
            if method_names:
                c.drawString(margin, y, f"{labels['payment_method']}: {method_names[:26]}")
                y -= 4 * mm

    y = dashed_rule(y, gap=5 * mm)
    c.setFillColor(_SLATE_600)
    c.setFont("Helvetica-Bold", 7.5)
    c.drawCentredString(width / 2, y, "Thank you for shopping with us!")
    y -= 3.8 * mm
    if footer_text:
        c.setFont("Helvetica", 6.8)
        c.setFillColor(_SLATE_400)
        for fline in _wrap_text(footer_text, "Helvetica", 6.8, content_w)[:3]:
            c.drawCentredString(width / 2, y, fline)
            y -= 3.2 * mm

    c.showPage()
    c.save()
    return buffer.getvalue()


def generate_purchase_order_pdf(*, purchase_order, tenant, business, language="en"):
    labels = _labels(language)
    doc = _DocumentCanvas()
    for line in _business_header(tenant, business):
        doc.line(line, size=9 if line != tenant.name else 14, bold=(line == tenant.name), gap=13)
    doc.space(8)
    doc.line(labels["purchase_order"], size=16, bold=True, gap=20)
    doc.line(f"#{purchase_order.po_number}", size=11, bold=True)
    doc.line(f"{labels['date']}: {purchase_order.order_date.isoformat()}")
    doc.line(f"{labels['supplier']}: {purchase_order.supplier.name}")
    doc.line(f"{labels['warehouse']}: {purchase_order.warehouse.name}")
    if purchase_order.expected_delivery_date:
        doc.line(f"{labels['expected_delivery']}: {purchase_order.expected_delivery_date.isoformat()}")
    doc.rule()

    columns_x = [doc.MARGIN, doc.MARGIN + 70 * mm, doc.MARGIN + 100 * mm, doc.MARGIN + 130 * mm, doc.MARGIN + 160 * mm]
    doc.table_row([labels["product"], labels["qty"], labels["unit_price"], labels["discount"], labels["line_total"]], columns_x, bold=True)
    doc.rule(gap=4)
    for po_line in purchase_order.lines.all():
        doc.table_row(
            [
                po_line.description or str(po_line.product),
                _clean_qty(po_line.quantity),
                _money(po_line.unit_cost, purchase_order.currency),
                _money(po_line.discount_amount, purchase_order.currency),
                _money(po_line.line_total, purchase_order.currency),
            ],
            columns_x,
        )
    doc.rule()
    doc.right(f"{labels['total']}: {_money(purchase_order.total_amount, purchase_order.currency)}", size=12, bold=True, gap=18)
    if purchase_order.notes:
        doc.space(6)
        doc.line(f"{labels['notes']}: {purchase_order.notes}", size=8)

    return doc.finish()


def generate_credit_note_pdf(*, sales_return, tenant, business, language="en"):
    labels = _labels(language)
    doc = _DocumentCanvas()
    for line in _business_header(tenant, business):
        doc.line(line, size=9 if line != tenant.name else 14, bold=(line == tenant.name), gap=13)
    doc.space(8)
    doc.line(labels["credit_note"], size=16, bold=True, gap=20)
    doc.line(f"#{sales_return.return_number}", size=11, bold=True)
    doc.line(f"{labels['original_order']}: {sales_return.sales_order.order_number}")
    doc.line(f"{labels['date']}: {sales_return.completed_at.date().isoformat() if sales_return.completed_at else '-'}")
    doc.rule()

    columns_x = [doc.MARGIN, doc.MARGIN + 70 * mm, doc.MARGIN + 100 * mm, doc.MARGIN + 150 * mm]
    doc.table_row([labels["product"], labels["qty"], labels["reason"], labels["refund_amount"]], columns_x, bold=True)
    doc.rule(gap=4)
    for return_line in sales_return.lines.all():
        doc.table_row(
            [
                str(return_line.sales_order_line.product_name_snapshot or return_line.sales_order_line.product),
                _clean_qty(return_line.quantity),
                return_line.reason.name,
                _money(return_line.refund_amount, sales_return.tenant.currency),
            ],
            columns_x,
        )
    doc.rule()
    doc.right(f"{labels['refund_amount']}: {_money(sales_return.total_refund_amount, sales_return.tenant.currency)}", size=12, bold=True, gap=18)

    return doc.finish()
