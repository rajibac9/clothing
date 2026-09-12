# Document Generation (Phase 23)

## Flow (spec section 36)

```text
Business Record (SalesOrder / PurchaseOrder / SalesReturn)
      |
      v
document_generators.py   (pure PDF rendering — reportlab, no DB access)
      |
      v
services._store_generated_pdf   (upload_file -> create_document, FINAL)
      |
      v
Document (status=FINAL) + File (private)
```

`POST /api/v1/documents/generate/` — `{"document_type": "sales_invoice",
"entity_type": "SALES_ORDER", "entity_id": "<public_id>"}`. See
`DOCUMENT_API.md`.

## Never a second calculation (spec section 37, Development Rule 67)

Every generator function takes the ALREADY-CONFIRMED business object and
reads its existing fields/lines directly — `SalesOrder.total_amount`,
`SalesOrderLine.line_total`, `PurchaseOrderLine.line_total`,
`SalesReturn.total_refund_amount`. Nothing in `document_generators.py`
sums a price, applies a discount, or computes tax. Verified by test
(`tests/test_document_generation.py`) that the order's own
`total_amount` and the generated file both exist independently — the
generator is never given a chance to disagree with the source record
because it never computes anything the source record didn't already
compute.

## Numbering (spec section 41)

| Document | Number source |
|---|---|
| Invoice / Receipt | `SalesOrder.order_number` (Phase 12) |
| Purchase Order | `PurchaseOrder.po_number` (Phase 10) |
| Credit Note | `SalesReturn.return_number` (Phase 15) |

No separate `INV-`/`CN-` sequence exists — this ERP has never had a
distinct "Invoice" record apart from the `SalesOrder` itself (confirmed
during Phase 21's own inspection: "no invoice model exists anywhere in
this ERP"), so treating the order's own number AS the invoice's number
is the only choice that doesn't create a second, competing numbering
system (spec section 41's own explicit warning).

## Idempotent per source record

Calling `generate_invoice_document` twice for the SAME `SalesOrder`
returns the ALREADY-generated `Document` (`_existing_generated_document`)
rather than creating a duplicate FINAL financial record — a user
double-clicking "Generate Invoice" (or a retried API call) never
produces two invoices for one sale.

## Preconditions (spec section 40, "follow the existing accounting/sales logic")

| Document | Requires |
|---|---|
| Invoice / Receipt | `SalesOrder.status != "draft"` |
| Purchase Order | `PurchaseOrder.status != "draft"` |
| Credit Note | `SalesReturn.status == "completed"` |

## Immutability (spec sections 45-46, Development Rule — see README)

A generated document is created directly in `DocumentStatus.FINAL`.
`services.replace_document_file` refuses outright once a document is in
`DocumentStatus.immutable_statuses()` (`FINAL`/`CANCELLED`/`ARCHIVED`) —
a correction is a NEW document (e.g. a fresh credit note), never an edit
of the original PDF's bytes. `DocumentFile` (the version-history
through-table) exists for the cases a future phase DOES need controlled
regeneration of a still-DRAFT/GENERATED document.

## Branding (spec sections 42-43)

Pulled live from `Tenant`/`BusinessProfile` at generation time — no
separate "document settings" model. `Tenant.logo` (an external URL,
Phase 02/05's own precedent) is deliberately NOT embedded as an image in
the PDF this phase — see `document_generators.py`'s own module docstring
for the SSRF/reliability reasoning. Business name/address/tax number/
phone/email render as text.

## Localization foundation (spec section 44)

Every label a generated PDF uses lives in ONE dict
(`document_generators._LABELS`), keyed by language code — currently only
`"en"`. Adding Nepali (or any other language) is translating that one
dict, never touching the layout code.

## Receipt vs Invoice layout (spec section 38)

`generate_receipt_pdf` uses an 80mm-wide page (a real POS receipt-roll
width) with a compact, minimal-whitespace layout — a genuinely different
`_DocumentCanvas(page_size=..., margin=...)` instance, not the same A4
invoice layout with a smaller font.
