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

BRANDING (spec sections 42-43): pulled from `Tenant`/`BusinessProfile` —
no new business-identity model. `Tenant.logo` is an EXTERNAL URL (Phase
02/05's own "URL-referenced, not stored" precedent) — embedding it as an
actual image in the PDF would mean this module fetching an arbitrary
external URL at document-generation time (a real SSRF/reliability risk
for a business-critical PDF). Deferred, documented: this phase renders
business name/address/contact/tax details as TEXT branding only; a
future phase can embed the logo once it is itself a `File` this app
manages (uploaded, validated, stored locally) rather than a bare URL.

LOCALIZATION (spec section 44): every user-visible label below is a
single dict (`_LABELS`) rather than scattered inline strings — the one
place a future translation pass touches.
"""

import io
from decimal import Decimal

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

_LABELS = {
    "en": {
        "invoice": "INVOICE", "receipt": "RECEIPT", "purchase_order": "PURCHASE ORDER", "credit_note": "CREDIT NOTE",
        "date": "Date", "customer": "Customer", "supplier": "Supplier", "branch": "Branch", "warehouse": "Warehouse",
        "product": "Product", "qty": "Qty", "unit_price": "Unit Price", "discount": "Discount", "tax": "Tax",
        "line_total": "Line Total", "subtotal": "Subtotal", "total": "Total", "payment_method": "Payment Method",
        "expected_delivery": "Expected Delivery", "notes": "Notes", "reason": "Reason", "original_order": "Original Order",
        "refund_amount": "Refund Amount", "amount_paid": "Amount Paid",
    }
}


def _labels(language="en"):
    return _LABELS.get(language, _LABELS["en"])


def _business_header(tenant, business):
    lines = [tenant.name]
    if business is not None:
        address_parts = [business.address_line_1, business.address_line_2, business.city, business.state_province]
        address = ", ".join(p for p in address_parts if p)
        if address:
            lines.append(address)
        if business.tax_number:
            lines.append(f"Tax No: {business.tax_number}")
    if tenant.phone:
        lines.append(f"Phone: {tenant.phone}")
    if tenant.email:
        lines.append(f"Email: {tenant.email}")
    return lines


class _DocumentCanvas:
    """A small, deliberately simple layout helper — plain text rows
    rather than full reportlab Platypus flowables (a documented
    simplification: predictable, easy-to-review output for this first
    implementation over a more elaborate templating layer)."""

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


def _money(amount, currency):
    return f"{currency} {Decimal(amount or 0):,.2f}"


def generate_invoice_pdf(*, sales_order, tenant, business, language="en", document_settings=None):
    """`document_settings` (Phase 24's own `apps.settings.models.
    DocumentSettings`, resolved business/branch-wide by the caller — see
    `apps.documents.services.generate_invoice_document`) is OPTIONAL —
    `None` renders every section, the exact behavior this function had
    before Phase 24 existed (Development Rule 62: an additive, optional
    parameter on an earlier phase's own function)."""
    labels = _labels(language)
    show_customer_address = document_settings is None or document_settings.show_customer_address
    show_tax = document_settings is None or document_settings.show_tax
    show_discount = document_settings is None or document_settings.show_discount
    show_sku = document_settings is None or document_settings.show_sku
    footer_text = document_settings.invoice_footer_text if document_settings else ""
    terms_text = document_settings.invoice_terms_text if document_settings else ""

    doc = _DocumentCanvas()
    for line in _business_header(tenant, business):
        doc.line(line, size=9 if line != tenant.name else 14, bold=(line == tenant.name), gap=13)
    doc.space(8)
    doc.line(labels["invoice"], size=16, bold=True, gap=20)
    doc.line(f"#{sales_order.order_number}", size=11, bold=True)
    doc.line(f"{labels['date']}: {sales_order.order_date.isoformat()}")
    if sales_order.branch_id:
        doc.line(f"{labels['branch']}: {sales_order.branch.name}")
    customer_name = sales_order.customer_name_snapshot or "Walk-in Customer"
    doc.line(f"{labels['customer']}: {customer_name}")
    if show_customer_address and sales_order.billing_address_snapshot:
        address = sales_order.billing_address_snapshot
        address_line = ", ".join(str(v) for v in address.values() if v)
        if address_line:
            doc.line(address_line, size=8)
    doc.rule()

    columns_x = [doc.MARGIN, doc.MARGIN + 70 * mm, doc.MARGIN + 100 * mm, doc.MARGIN + 130 * mm, doc.MARGIN + 160 * mm]
    doc.table_row([labels["product"], labels["qty"], labels["unit_price"], labels["discount"], labels["line_total"]], columns_x, bold=True)
    doc.rule(gap=4)
    for sales_line in sales_order.lines.all():
        product_label = sales_line.product_name_snapshot or str(sales_line.product)
        if show_sku and sales_line.sku_snapshot:
            product_label = f"{product_label} ({sales_line.sku_snapshot})"
        doc.table_row(
            [
                product_label,
                str(sales_line.quantity),
                _money(sales_line.unit_price, sales_order.currency),
                _money(sales_line.discount_amount, sales_order.currency) if show_discount else "-",
                _money(sales_line.line_total, sales_order.currency),
            ],
            columns_x,
        )
    doc.rule()

    doc.right(f"{labels['subtotal']}: {_money(sales_order.subtotal, sales_order.currency)}")
    if show_discount:
        doc.right(f"{labels['discount']}: {_money(sales_order.discount_amount, sales_order.currency)}")
    if show_tax:
        doc.right(f"{labels['tax']}: {_money(sales_order.tax_amount, sales_order.currency)}")
    doc.right(f"{labels['total']}: {_money(sales_order.total_amount, sales_order.currency)}", size=12, bold=True, gap=18)

    if terms_text:
        doc.space(8)
        doc.line(terms_text, size=7)
    if footer_text:
        doc.space(6)
        doc.line(footer_text, size=7)

    return doc.finish()


def generate_receipt_pdf(*, sales_order, tenant, business, language="en", document_settings=None):
    """spec section 38 — compact, POS-shaped: narrower page, less
    whitespace than the full invoice layout above. `document_settings`
    is the same optional, additive parameter `generate_invoice_pdf`
    takes — see that function's own docstring."""
    labels = _labels(language)
    show_tax = document_settings is None or document_settings.show_tax
    show_payment_method = document_settings is None or document_settings.show_payment_method
    footer_text = document_settings.receipt_footer_text if document_settings else ""

    doc = _DocumentCanvas(page_size=(80 * mm, 200 * mm), margin=4 * mm)

    doc.line(tenant.name, size=11, bold=True, gap=14)
    if business is not None and business.address_line_1:
        doc.line(business.address_line_1, size=7, gap=10)
    doc.line(labels["receipt"], size=9, bold=True, gap=12)
    doc.line(f"#{sales_order.order_number}", size=8, gap=10)
    doc.line(f"{sales_order.order_date.isoformat()}", size=8, gap=12)
    doc.rule(gap=4)

    for sales_line in sales_order.lines.all():
        doc.line(f"{sales_line.product_name_snapshot or sales_line.product} x{sales_line.quantity}", size=7, gap=9)
        doc.right(_money(sales_line.line_total, sales_order.currency), size=7, gap=10)
    doc.rule(gap=4)
    if show_tax:
        doc.right(f"{labels['tax']}: {_money(sales_order.tax_amount, sales_order.currency)}", size=7, gap=9)
    doc.right(f"{labels['total']}: {_money(sales_order.total_amount, sales_order.currency)}", size=9, bold=True, gap=14)

    payment = getattr(sales_order, "payment", None)
    if payment is not None:
        doc.line(f"{labels['amount_paid']}: {_money(payment.amount_paid, payment.currency)}", size=7, gap=10)
        if show_payment_method:
            method_names = ", ".join(t.payment_method.name for t in payment.transactions.filter(status="success"))
            if method_names:
                doc.line(f"{labels['payment_method']}: {method_names}", size=7, gap=10)

    if footer_text:
        doc.space(4)
        doc.line(footer_text, size=7)

    return doc.finish()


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
                str(po_line.quantity),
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
                str(return_line.quantity),
                return_line.reason.name,
                _money(return_line.refund_amount, sales_return.tenant.currency),
            ],
            columns_x,
        )
    doc.rule()
    doc.right(f"{labels['refund_amount']}: {_money(sales_return.total_refund_amount, sales_return.tenant.currency)}", size=12, bold=True, gap=18)

    return doc.finish()
