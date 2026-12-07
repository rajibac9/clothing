"""
CSV export foundation (Phase 21 spec sections 81-82). Every export:

1. requires a SEPARATE `.export` permission on top of the report's own
   `.view` (never let holding `.view` alone be enough to download data —
   spec section 82's own "never export unrestricted data");
2. runs through the EXACT SAME selector, with the EXACT SAME resolved
   filters, as the ordinary JSON response — a user who can only see
   Branch A in the JSON response can only ever export Branch A too,
   because it is the identical query, not a second, unfiltered one;
3. is capped at `MAX_EXPORT_ROWS` (spec section 83's pagination
   discipline extended to exports — never an unbounded dump);
4. is logged (spec section 93 — "audit report export/sensitive report
   access") via this project's standard structured-logging convention,
   never a new audit-log model.

EXCEL: not implemented in this phase — this project has no XLSX-writing
dependency (`openpyxl`/`xlsxwriter`) in `requirements/base.txt`, and
adding one is a deliberate dependency decision left for whenever a real
need for a native `.xlsx` (formulas, multiple sheets, ...) arises. CSV
opens correctly in Excel/Sheets/Numbers natively, so the practical need
spec section 81 describes is already met.
"""

import csv
import io
import logging

from django.http import HttpResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from .constants import MAX_EXPORT_ROWS

logger = logging.getLogger("erpfornepal.reports")


def _flatten_cell(val):
    if isinstance(val, dict):
        return ", ".join(f"{k}: {v}" for k, v in val.items())
    if isinstance(val, (list, tuple)):
        return ", ".join(str(x) for x in val)
    if val is None:
        return ""
    return val


def rows_to_csv_response(rows, *, filename, fieldnames=None):
    rows = list(rows)[:MAX_EXPORT_ROWS]
    if not fieldnames:
        fieldnames = list(rows[0].keys()) if rows else []

    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = f'attachment; filename="{filename}.csv"'
    writer = csv.DictWriter(response, fieldnames=fieldnames, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({k: _flatten_cell(v) for k, v in row.items()})
    return response


def rows_to_pdf_response(rows, *, filename, title=None, tenant_name="", fieldnames=None):
    rows = list(rows)[:MAX_EXPORT_ROWS]
    if not fieldnames:
        # Exclude bulky internal UUID columns when human-readable names exist
        all_keys = list(rows[0].keys()) if rows else []
        fieldnames = [
            k for k in all_keys
            if not (k.endswith("_id") and k[:-3] + "_name" in all_keys) and k != "attributes"
        ] or all_keys

    buffer = io.BytesIO()
    page_w, page_h = landscape(A4)
    margin = 12 * mm
    c = canvas.Canvas(buffer, pagesize=(page_w, page_h))

    def draw_header(page_num):
        y = page_h - margin
        c.setFillColor(colors.HexColor("#0F172A"))
        c.setFont("Helvetica-Bold", 13)
        header_title = title or filename.replace("-", " ").title()
        c.drawString(margin, y, f"{tenant_name} — {header_title}" if tenant_name else header_title)
        c.setFont("Helvetica", 8)
        c.setFillColor(colors.HexColor("#64748B"))
        c.drawRightString(page_w - margin, y, f"Page {page_num} • Total rows: {len(rows)}")
        y -= 6 * mm
        c.setStrokeColor(colors.HexColor("#CBD5E1"))
        c.line(margin, y, page_w - margin, y)
        y -= 5 * mm
        if fieldnames:
            col_w = (page_w - 2 * margin) / max(1, len(fieldnames))
            c.setFillColor(colors.HexColor("#334155"))
            c.setFont("Helvetica-Bold", 7.5)
            for idx, col in enumerate(fieldnames):
                label = col.replace("_", " ").upper()[:22]
                c.drawString(margin + idx * col_w, y, label)
            y -= 3 * mm
            c.setStrokeColor(colors.HexColor("#E2E8F0"))
            c.line(margin, y, page_w - margin, y)
            y -= 4.5 * mm
        return y

    page_num = 1
    y = draw_header(page_num)
    col_w = (page_w - 2 * margin) / max(1, len(fieldnames)) if fieldnames else (page_w - 2 * margin)

    if not rows:
        c.setFont("Helvetica", 9)
        c.setFillColor(colors.HexColor("#64748B"))
        c.drawString(margin, y, "No records found for the selected filters.")
    else:
        for row in rows:
            if y < margin + 8 * mm:
                c.showPage()
                page_num += 1
                y = draw_header(page_num)
            c.setFont("Helvetica", 7.5)
            c.setFillColor(colors.HexColor("#0F172A"))
            for idx, col in enumerate(fieldnames):
                val_str = str(_flatten_cell(row.get(col, "")))[:28]
                c.drawString(margin + idx * col_w, y, val_str)
            y -= 4.8 * mm

    c.save()
    response = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}.pdf"'
    return response


class CSVExportMixin:
    """A view opts in by also setting `export_permission_code` and
    passing its own already-computed rows to `maybe_export()`.
    `?export=csv` or `?export=pdf` switches the response; anything else
    keeps the normal JSON envelope."""

    export_permission_code = None
    export_filename = "report"

    def finalize_response(self, request, response, *args, **kwargs):
        if isinstance(response, HttpResponse) and not hasattr(response, "data"):
            return response
        return super().finalize_response(request, response, *args, **kwargs)

    def get_permissions(self):
        permissions = super().get_permissions()
        if self.request.query_params.get("export") in ("csv", "pdf"):
            from apps.roles.permissions import HasRBACPermission

            assert self.export_permission_code, f"{type(self).__name__} must set export_permission_code"
            permissions = permissions + [HasRBACPermission(self.export_permission_code)()]
        return permissions

    def maybe_export(self, request, rows):
        export_fmt = request.query_params.get("export")
        if export_fmt not in ("csv", "pdf"):
            return None
        if isinstance(rows, dict):
            # Flatten bucketed dict reports (such as inventory aging) for tabular export
            flat_rows = []
            for bucket, items in rows.items():
                if isinstance(items, list):
                    for item in items:
                        flat_rows.append({"bucket": bucket, **item})
            rows = flat_rows
        logger.info(
            "reports.export",
            extra={
                "report": self.export_filename,
                "format": export_fmt,
                "tenant_id": request.tenant.pk,
                "user_id": request.user.pk,
            },
        )
        if export_fmt == "pdf":
            return rows_to_pdf_response(
                rows,
                filename=self.export_filename,
                tenant_name=getattr(request.tenant, "name", ""),
            )
        return rows_to_csv_response(rows, filename=self.export_filename)
