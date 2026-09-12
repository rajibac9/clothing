# Document Permissions (Phase 23)

## Catalog

```text
documents.document.view
documents.document.upload
documents.document.download
documents.document.update
documents.document.delete
documents.document.generate
documents.document.manage
```

One resource (`document`) for the whole `apps.documents` module —
`File` is an internal building block with no permission of its own
(never exposed as its own endpoint). `.download` is deliberately
separate from `.view` (spec section 14's own list) — a role can see
THAT a document exists (title, type, size) without necessarily being
able to pull its bytes; no role in this project's default catalog
actually uses that split today, but the permission exists for a future
one that wants it.

## Role grants (summary — see `seed_rbac.py` for the authoritative list)

| Role | Gets |
|---|---|
| STORE_OWNER | everything (blanket `NON_PLATFORM_MODULES` grant, unchanged since Phase 04) |
| STORE_MANAGER | `.view/.upload/.download/.update/.generate` — day-to-day document handling; never `.delete`/`.manage` |
| INVENTORY_MANAGER | `.view/.upload/.download/.generate` — receiving supplier invoices, generating POs |
| SALES_MANAGER | `.view/.upload/.download/.generate` — generating invoices/receipts/credit notes |
| ACCOUNTANT | `.view/.upload/.download/.update/.delete/.generate/.manage` — this project's senior financial-document role |
| CASHIER | `.view/.download/.generate` only — printing/reprinting a receipt; never upload/update/delete/manage |
| EMPLOYEE (baseline) | none — spec section 14's own explicit "do not automatically give all employees document access" |

## Product images / Expense receipts / Employee documents: their OWN permissions, never duplicated

Uploading a product image still checks `products.media.manage`/
`products.variant_media.manage` (Phase 06/07, unchanged) — NOT
`documents.document.upload`. Expense receipts and employee documents
still check `expenses.attachment.*`/`employees.document.*` (Phase 16/18,
unchanged). `documents.document.*` governs only: the generic `/api/v1/
documents/` resource, the generic Attachment API's `.upload`/`.delete`
(layered ON TOP of each entity's own view/update permission — see
below), and `.generate`/`.download`/`.manage` project-wide.

## Generic attachments: TWO permissions required, both (spec sections 9-10)

Mirrors Phase 21's own "separate `.export` permission on top of `.view`"
precedent exactly:

1. The entity's OWN permission (`suppliers.supplier.view`, `customers.
   customer.view`, `purchasing.purchase_order.view`, `purchasing.
   receipt.view`, `business.business.view` — see `registry.py`) — can
   you see THIS record at all.
2. `documents.document.upload`/`.download`/`.delete` — are you allowed
   to handle files at all.

Neither alone is sufficient — checked explicitly in
`views/attachments.py` (a plain `has_permission()` call, not a
declarative `permission_classes` list, since the entity being checked
is only known after resolving `entity_type`/`entity_id`).

## Self-scoped? No — documents are never "mine" the way a notification is

Unlike Phase 22's notification mailbox (self-scoped, no RBAC permission
needed beyond tenant membership), a `Document`/`Attachment` is always a
BUSINESS record someone else may also need to see — every endpoint here
is RBAC-gated, with no "it's my own upload" bypass.

## Tenant isolation (spec section 89, Development Rule 12)

`Document`/`File` both carry a direct `tenant` FK; every queryset filters
by `request.tenant`. A well-formed `public_id` from another tenant 404s
(never a 403, which would confirm the id exists) — see
`tests/test_tenant_isolation.py`.
