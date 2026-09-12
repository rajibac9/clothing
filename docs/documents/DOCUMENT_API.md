# Document API (Phase 23)

All endpoints require `Authorization: Bearer <token>` and
`X-Tenant-ID: <tenant public_id>`.

## Documents

| Method | Path | Permission |
|---|---|---|
| GET | `/api/v1/documents/` | `documents.document.view` |
| POST | `/api/v1/documents/` (multipart: `file`, `document_type`, `title`, `description`, `entity_type`, `entity_id`) | `documents.document.upload` |
| GET | `/api/v1/documents/{id}/` | `documents.document.view` |
| PATCH | `/api/v1/documents/{id}/` (`title`, `description`) | `documents.document.update` |
| DELETE | `/api/v1/documents/{id}/` (DRAFT only — see DOCUMENT_RETENTION.md) | `documents.document.delete` |
| GET | `/api/v1/documents/{id}/download/` (`?inline=true` for images) | `documents.document.download` |
| POST | `/api/v1/documents/{id}/finalize/` | `documents.document.manage` |
| POST | `/api/v1/documents/{id}/cancel/` | `documents.document.update` |
| POST | `/api/v1/documents/{id}/archive/` | `documents.document.update` |
| POST | `/api/v1/documents/generate/` (`document_type`, `entity_type`, `entity_id`) | `documents.document.generate` |
| GET | `/api/v1/documents/storage-usage/` | `documents.document.view` |

### List filters (spec sections 58-60 — allowlisted)

```http
GET /api/v1/documents/?document_type=sales_invoice
GET /api/v1/documents/?status=final
GET /api/v1/documents/?entity_type=SALES_ORDER&entity_id=<public_id>
GET /api/v1/documents/?search=contract
GET /api/v1/documents/?uploaded_by=<user public_id>
GET /api/v1/documents/?date_from=2026-01-01&date_to=2026-01-31
```

Paginated via `common.pagination.pagination.StandardResultsSetPagination`
(spec section 60 — never an unbounded list).

### Response shape (spec section 86)

```json
{
  "id": "b3f1...-uuid",
  "document_type": "sales_invoice",
  "title": "Invoice SO-2026-000042",
  "description": "",
  "status": "final",
  "reference_number": "SO-2026-000042",
  "entity_type": "SALES_ORDER",
  "entity_id": "c4e2...-uuid",
  "file": {
    "filename": "invoice-SO-2026-000042.pdf",
    "mime_type": "application/pdf",
    "size": 24576,
    "created_at": "2026-09-12T10:30:00Z"
  },
  "created_at": "2026-09-12T10:30:00Z",
  "finalized_at": "2026-09-12T10:30:00Z"
}
```

`file` is an image-shaped preview (`width`/`height`/`thumbnail_url`/
`url`) when the underlying file is an image — never an internal storage
path either way (spec section 34).

## Attachments (generic — spec sections 9-10, 55)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/attachments/?entity_type=SUPPLIER&entity_id=<public_id>` | entity's own `.view` permission |
| POST | `/api/v1/attachments/` (multipart: `entity_type`, `entity_id`, `file`, `label`) | entity's own permission AND `documents.document.upload` |
| DELETE | `/api/v1/attachments/{id}/?entity_type=...&entity_id=...` | entity's own permission AND `documents.document.delete` |

`entity_type` is one of `apps.documents.registry.attachable_entity_types()`
(`SUPPLIER`, `CUSTOMER`, `PURCHASE_ORDER`, `GOODS_RECEIPT`,
`BUSINESS_PROFILE`) — anything else is a 400. `entity_id` is always the
target's own `public_id`.

## Product images — see PRODUCT_MEDIA.md

```http
POST   /api/v1/products/{id}/images/            {"image_url": "..."}   (Phase 06, unchanged)
POST   /api/v1/products/{id}/images/upload/      multipart: file        (Phase 23)
GET    /api/v1/products/{id}/images/
DELETE /api/v1/products/{id}/images/{image_id}/
POST   /api/v1/products/{id}/images/{image_id}/set-primary/
POST   /api/v1/variants/{id}/images/upload/      multipart: file        (Phase 23, variant equivalent)
```

## Error handling (spec section 87)

Standard project envelope (`common.exceptions.handlers.
custom_exception_handler`) — `{"success": false, "message": "...",
"errors": {...}}`. Never a filesystem path, storage credential, or stack
trace.
