# Document Retention (Phase 23)

## Soft delete for business documents (spec section 61)

A `Document` past `DRAFT` is never hard-deleted through the API —
`services.delete_document` explicitly rejects anything but `DRAFT`
(`ApplicationError`); the path for a real, generated/uploaded business
document is `archive()` (`status=ARCHIVED`), never `DELETE`. Financial
documents (invoices, credit notes, purchase orders) are created directly
in `FINAL` and can only ever move to `ARCHIVED`/`CANCELLED` — never
deleted at all.

## File soft delete + grace period (spec section 62)

`services.soft_delete_file` marks a `File` `status=DELETED` and releases
its quota immediately, but the underlying storage BYTES are kept for
`tasks.DELETED_FILE_GRACE_PERIOD_DAYS` (7 days) — `manage.py
cleanup_documents` (via `tasks.cleanup_deleted_files`) only removes them
after that window, AND only if `services.is_file_referenced` still says
no. This protects an in-flight download URL (or a request that raced
the delete) from a sudden 404 on the object it was about to fetch.

## Orphan detection (spec section 63) — report, never auto-delete

`tasks.detect_orphan_files` scans every ACTIVE `File` for one with no
reference anywhere (`Document.file`, `DocumentFile.file`, `Attachment.
file`, `ProductImage.file`, `ProductVariantImage.file`,
`ExpenseAttachment.file`, `EmployeeDocument.file`, or a thumbnail's
`parent_file`) and returns the list — a human/ops review step, never an
automatic deletion. A genuinely orphaned file would normally already be
caught by the soft-delete-on-removal path in every service function that
removes a reference (`remove_image`, `remove_attachment`, ...); this
scan exists as a safety net for anything that slipped through (a bug, a
direct DB edit, ...).

## Temporary documents (spec section 80)

Only `DocumentType.REPORT_DOCUMENT` is treated as disposable.
`tasks.cleanup_expired_temporary_documents` (`TEMPORARY_DOCUMENT_
RETENTION_DAYS`, default 7) expires the underlying file IMMEDIATELY
(`services.expire_temporary_file` — bypassing the normal grace period on
purpose, since a report export was never meant to be long-lived) while
keeping the `Document` row itself as a historical stub
(`status=ARCHIVED`). Every OTHER document type (invoices, receipts,
purchase orders, credit notes, supplier/customer/business documents) is
never auto-expired.

## Suggested cron

| Command | Purpose | Suggested schedule |
|---|---|---|
| `cleanup_documents --deleted` (`tasks.cleanup_deleted_files`) | Physically remove storage bytes past the soft-delete grace period | daily |
| `cleanup_documents --temporary` (`tasks.cleanup_expired_temporary_documents`) | Expire old report exports | daily |
| `cleanup_documents --orphans` (`tasks.detect_orphan_files`) | Report-only orphan scan | weekly |

(A single `manage.py cleanup_documents` command with these three flags —
see `management/commands/cleanup_documents.py` — mirrors
`apps.notifications`' own `cleanup_notifications` precedent from Phase 22.)

## Why hard delete is still correct for the underlying storage bytes

The `Document`/business record itself is never destroyed by any of the
above (only `File` bytes, and only for a type this phase explicitly
classified as disposable, or after every reference is confirmed gone).
This mirrors Phase 22's own reasoning for notification retention: a
`File` is a storage/inbox-shaped record, not the system of record for
the underlying business event — the `SalesOrder`/`PurchaseOrder`/
`SalesReturn` itself remains exactly as durable as its own owning phase
already makes it, regardless of what happens to a PDF rendering of it.
