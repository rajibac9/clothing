# Document Settings (Phase 24)

`GET/PATCH /api/v1/settings/documents/?branch=<public_id>` —
`DocumentSettings`, the SECOND scope with a branch override (see
POS_SETTINGS.md for the identical business-default-then-branch-override
mechanics).

| Field | Default | Consumed by |
|---|---|---|
| `show_customer_address` | `True` | `generate_invoice_pdf` |
| `show_tax` | `True` | `generate_invoice_pdf` / `generate_receipt_pdf` |
| `show_sku` | `True` | `generate_invoice_pdf` |
| `show_barcode` | `False` | reserved — `generate_invoice_pdf` doesn't render a barcode this phase either (no barcode-rendering library exists in this project); the field exists for a future generator upgrade |
| `show_discount` | `True` | `generate_invoice_pdf` |
| `show_payment_method` | `True` | `generate_receipt_pdf` |
| `invoice_footer_text` / `invoice_terms_text` | blank | `generate_invoice_pdf` |
| `receipt_footer_text` | blank | `generate_receipt_pdf` |

## Real integration, not a stub (spec sections 40-42)

`apps.documents.document_generators.generate_invoice_pdf`/
`generate_receipt_pdf` (Phase 23) each gained an OPTIONAL
`document_settings` parameter — `None` (the default) renders every
section, EXACTLY the behavior these functions had before this phase
existed (Development Rule 62: an additive, optional parameter on an
earlier phase's own function). `apps.documents.services.
generate_invoice_document`/`generate_receipt_document` resolve the
SalesOrder's own branch through `apps.settings.services.
resolve_document_settings` and pass the result through — verified live
(a generated invoice PDF's byte size and content genuinely change when
`show_discount`/footer text are toggled) and by Phase 23's OWN
regression suite still passing unchanged (68/68) after this addition.

## No second template engine (spec section 40)

These are TOGGLES the EXISTING generator conditionally renders around —
never a new templating language, never a duplicate of
`apps.documents.document_generators`'s own layout code.

## Logo — not wired into the PDF (spec section 33)

`Tenant.logo` is an external URL; `document_generators.py`'s own module
docstring already documents why embedding it as an image in a
server-generated PDF is deliberately out of scope (an SSRF/reliability
risk for a business-critical document) — unchanged by this phase.
