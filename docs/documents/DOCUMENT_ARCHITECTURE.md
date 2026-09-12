# Document Architecture (Phase 23)

## Flow

```text
ERP MODULE (Products/Suppliers/Sales/Purchasing/Returns/Expenses/...)
    |
    v
apps.documents.services  (the ONE place a File/Document/Attachment row
    |                      is ever created — mirrors every prior
    |                      phase's own "one sanctioned entry point")
    |-- validators.py      real byte-signature sniffing, never trust
    |                      Content-Type/extension alone
    |-- storage.py         StorageBackend abstraction — LocalStorageBackend
    |                      today, S3/R2 later, never touched directly
    |-- quota (StorageUsage)  select_for_update-locked reserve/release
    v
File (metadata row)  +  physical bytes in PRIVATE_STORAGE_ROOT or
                          PUBLIC_MEDIA_ROOT (never both, never the DB)
    |
    +-- Document          a business record wrapping one File (+ version
    |                      history via DocumentFile)
    +-- Attachment         generic file-to-record link (registry.py allowlist)
    +-- ProductImage.file / ProductVariantImage.file   (Phase 06/07's own
    |                      models, additively extended)
    +-- ExpenseAttachment.file / EmployeeDocument.file  (Phase 16/18's own
                           models, additively extended — schema only,
                           service/view wiring deferred, see below)
```

## File vs Document vs Attachment (spec section 5)

- **File** — one physical object's metadata. Never directly exposed as
  its own top-level API resource; every other model below points AT one.
- **Document** — a business record with a lifecycle (`DocumentStatus`)
  that happens to reference a file (an invoice, a generated report, a
  manually uploaded supplier contract with no better home). This is
  `/api/v1/documents/`'s own primary resource.
- **Attachment** — "this file belongs to that OTHER record" with no
  lifecycle of its own (a supplier's contract PDF, a customer's signed
  agreement). Generic, allowlisted (`registry.py`), never a bare
  ContentType/object_id pair trusted from a client.

## Why TWO storage roots, never one (spec sections 2-3, 31-34)

`PUBLIC_MEDIA_ROOT` (served under `PUBLIC_MEDIA_URL`, e.g. for product
images an e-commerce frontend loads directly) and `PRIVATE_STORAGE_ROOT`
(never wired into any URL pattern anywhere in this project — see
`storage.py`'s own module docstring) are structurally separate
directories. This is the single decision that makes "a business
document is never publicly reachable by guessing a URL" true by
construction rather than by convention.

## Why File/Document/Attachment, not one polymorphic model

Development Rule 101/102 ("do not duplicate business logic / do not
rewrite existing modules") already gave this project THREE precedents
for "a record with a file" before this phase even started —
`ProductImage`/`ProductVariantImage` (Phase 06/07), `ExpenseAttachment`
(Phase 16), `EmployeeDocument` (Phase 18) — all URL-only, all explicitly
deferring real upload handling to "a future dedicated media-handling
phase" (this one). Rather than replacing any of them, this phase:

1. Adds an OPTIONAL `file` FK (pointing at the new `File` model) to each
   of the four existing models, alongside their existing URL field —
   both paths coexist permanently (see each model's own updated
   docstring and `CheckConstraint`).
2. Wires the SERVICE/VIEW layer for the two with the most immediate,
   widely-used payoff: `ProductImage`/`ProductVariantImage` (a real
   multipart upload endpoint, `POST /products/{id}/images/upload/`).
3. Leaves `ExpenseAttachment`/`EmployeeDocument`'s upload/view layer on
   their EXISTING `file_url`-based flow for now — the schema is ready
   (their `file` column exists and works if set directly), but wiring a
   second upload path onto two already-complete, already-tested Phase
   16/18 features was judged lower priority than the NEW capabilities
   (generic Attachment API, PDF generation, product media) this phase
   otherwise had no path to at all. A future phase can add the
   equivalent `upload/` action to each with no schema change.
4. Builds ONE new generic `Attachment` model for every OTHER entity that
   has no attachment mechanism at all yet (Supplier, Customer,
   PurchaseOrder, GoodsReceipt, BusinessProfile) — see `registry.py`.

## Numbering (spec section 41)

`Document.reference_number` is always a SNAPSHOT of the SOURCE record's
own already-assigned number (`SalesOrder.order_number`, `PurchaseOrder.
po_number`, `SalesReturn.return_number`) — this app has no numbering
sequence of its own anywhere. See `DOCUMENT_GENERATION.md`.

## No async task queue (spec section 52)

Same as Phase 22: no Celery/task queue exists anywhere in this project.
`tasks.py` holds plain, directly-callable functions for cleanup/orphan-
detection, invoked by management commands a cron entry runs — the exact
`apps.loyalty.services.expiration`/`apps.notifications.tasks` precedent.
PDF generation and thumbnailing happen SYNCHRONOUSLY at request time in
this phase (documents/images are small enough that this is genuinely
fine); the functions are still structured as plain, pure functions so a
future real queue could wrap them unchanged if volume ever demands it.

## Adaptation from the spec's suggested file layout

`exceptions.py` was not created — every service function raises
`common.exceptions.exceptions.ApplicationError` (or lets Django's/DRF's
own `ObjectDoesNotExist`/`NotFound` propagate), exactly like every other
app in this project; no app in this codebase has ever defined its own
exception hierarchy. `permissions.py` was not created — no endpoint here
needs a bespoke `BasePermission` subclass beyond `apps.roles.permissions.
HasRBACPermission` (configuration/CRUD endpoints) and plain
`IsAuthenticated`+`HasTenantContext` (the generic attachment endpoints,
which do their own two-permission check inline — see
`DOCUMENT_PERMISSIONS.md`).
