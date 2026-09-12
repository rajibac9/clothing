# Report Exports (Phase 21)

Source: `apps/reports/exports.py`.

## Format

**CSV only** in this phase. This project has no XLSX-writing dependency
(`openpyxl`/`xlsxwriter`) in `requirements/base.txt`; adding one is a
deliberate dependency decision left for whenever a real need for a
native `.xlsx` (formulas, multiple sheets, ...) arises. CSV opens
correctly in Excel/Sheets/Numbers natively, so the practical need spec
section 81 describes is already met without a new dependency. PDF is
explicitly future work per the spec's own wording.

## How to export

Append `?export=csv` to any endpoint that supports it (see the table
below). **Not** `?format=csv` — DRF's own `URL_FORMAT_OVERRIDE` setting
already reserves the `format` query parameter for its content-negotiation
renderer lookup, and this project's `DEFAULT_RENDERER_CLASSES` has no
CSV renderer registered there; reusing that name would make DRF itself
reject the request with a 404 before this view ever ran (discovered and
worked around during this phase's own implementation — see `apps/
reports/exports.py`'s module docstring).

## Endpoints with export support in this phase

| Endpoint | Export permission |
|---|---|
| `GET /reports/sales/products/` | `reports.sales.export` |
| `GET /reports/customers/sales/` | `reports.customers.export` |
| `GET /reports/suppliers/` | `reports.suppliers.export` |
| `GET /reports/expenses/by-category/` | `reports.expenses.export` |
| `GET /reports/payments/` | `reports.payments.export` |

These five are a representative set across five different domains,
proving the `CSVExportMixin` pattern end-to-end (including its own
dedicated test coverage). Adding export to any other list-shaped report
is a small, mechanical change — mix in `CSVExportMixin`, set
`export_permission_code`/`export_filename`, and call `self.maybe_export
(request, rows) or self.ok(rows)` instead of `self.ok(rows)` — the same
three lines every one of the five above already uses.

## Security (spec section 82) — never bypasses permissions

1. **A separate `.export` permission is required on top of `.view`.**
   Holding `reports.sales.view` alone is never enough to download a
   CSV — `CSVExportMixin.get_permissions()` adds the export-specific
   `HasRBACPermission` check only when `?export=csv` is present, so a
   403 is returned (not a silent fallback to JSON) if the caller lacks
   it.
2. **The export runs through the IDENTICAL selector call, with the
   IDENTICAL resolved filters, as the ordinary JSON response** — never
   a second, unfiltered query. A user who can only see Branch A's data
   in the JSON response can only ever export Branch A's data too,
   because `?export=csv` changes nothing about which rows are computed,
   only how the result is rendered.
3. **Tenant isolation is inherited for free** — the selector call itself
   is already tenant-scoped; there is no separate "export query" that
   could accidentally skip that filter.
4. **Row cap**: `MAX_EXPORT_ROWS` (10,000, `apps/reports/constants.py`)
   — never an unbounded dump, extending this project's pagination
   discipline (spec section 83) to exports.
5. **Audited**: every export logs `reports.export` with the report name,
   tenant id, and user id (see `REPORT_SECURITY.md`'s Audit section).

## Response shape

A CSV export bypasses the project's normal `{"success", "data"}` JSON
envelope entirely (`CSVExportMixin.finalize_response()` detects the
plain `django.http.HttpResponse` and returns it unmodified) — the
response is a real `text/csv` file with a `Content-Disposition:
attachment; filename="<report>.csv"` header, exactly what a browser or
HTTP client expects for a file download.
