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
import logging

from django.http import HttpResponse

from .constants import MAX_EXPORT_ROWS

logger = logging.getLogger("erpfornepal.reports")


def rows_to_csv_response(rows, *, filename, fieldnames=None):
    rows = list(rows)[:MAX_EXPORT_ROWS]
    if not fieldnames:
        fieldnames = list(rows[0].keys()) if rows else []

    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = f'attachment; filename="{filename}.csv"'
    writer = csv.DictWriter(response, fieldnames=fieldnames, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return response


class CSVExportMixin:
    """A view opts in by also setting `export_permission_code` and
    passing its own already-computed rows to `maybe_export()`.
    `?export=csv` switches the response; anything else keeps the normal
    JSON envelope. Deliberately NOT named `?format=` — DRF's own
    `URL_FORMAT_OVERRIDE` already reserves that query parameter for its
    content-negotiation renderer lookup (`DEFAULT_RENDERER_CLASSES` has
    no CSV renderer registered there), so reusing it here would make
    DRF itself reject the request before this view ever ran."""

    export_permission_code = None
    export_filename = "report"

    def finalize_response(self, request, response, *args, **kwargs):
        # A CSV export is a plain django.http.HttpResponse, not a DRF
        # Response — SuccessEnvelopeMixin's own finalize_response (mixed
        # in on ReportAPIView) assumes every response has `.data`, so a
        # raw HttpResponse must skip past it entirely rather than being
        # unwrapped into the usual {"success", "data"} envelope.
        if isinstance(response, HttpResponse) and not hasattr(response, "data"):
            return response
        return super().finalize_response(request, response, *args, **kwargs)

    def get_permissions(self):
        permissions = super().get_permissions()
        if self.request.query_params.get("export") == "csv":
            from apps.roles.permissions import HasRBACPermission

            assert self.export_permission_code, f"{type(self).__name__} must set export_permission_code"
            permissions = permissions + [HasRBACPermission(self.export_permission_code)()]
        return permissions

    def maybe_export(self, request, rows):
        if request.query_params.get("export") != "csv":
            return None
        logger.info("reports.export", extra={"report": self.export_filename, "tenant_id": request.tenant.pk, "user_id": request.user.pk})
        return rows_to_csv_response(rows, filename=self.export_filename)
