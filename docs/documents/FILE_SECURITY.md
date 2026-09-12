# File Security (Phase 23)

## MIME / content validation (spec sections 19, 23) — never trust the client

`validators.validate_upload` sniffs the ACTUAL bytes against
`constants.FILE_SIGNATURES` (magic numbers) restricted to the caller's
own allowlist (images-only for a product image, the full document
allowlist for `/api/v1/documents/`) — a `.jpg` extension and an
`image/jpeg` `Content-Type` header are never, by themselves, enough. An
image additionally goes through Pillow (`validate_image_dimensions`),
which independently re-verifies the format from real content and
rejects anything Pillow itself can't decode, or whose dimensions exceed
`MAX_IMAGE_DIMENSION_PX`.

Verified by test with a file that has a correct extension/Content-Type
but is NOT actually valid image content — rejected
(`tests/test_file_validation.py`).

## Never execute an uploaded file (spec section 24)

Every uploaded file lands in `PRIVATE_STORAGE_ROOT` or
`PUBLIC_MEDIA_ROOT` — both OUTSIDE `STATIC_ROOT`, and neither is ever
passed through any interpreter. `PRIVATE_STORAGE_ROOT` is never wired
into any URL pattern at all (see `storage.py`'s own module docstring) —
there is no code path in this project that could execute it even if the
underlying webserver were misconfigured, because Django never SERVES it
directly; the only access is `views.py` reading bytes and streaming a
`FileResponse`.

## Storage keys (spec sections 26-27, 66) — see FILE_STORAGE.md

Server-generated (`tenant/<public_id>/<uuid4>.<ext>`), never derived
from the client's filename. Path traversal is structurally impossible.

## IDOR (spec section 67)

Every `Document`/`File` lookup filters by `tenant=request.tenant` before
ever reaching the requested `public_id` — a well-formed id belonging to
another tenant 404s (Development Rule 12), verified by
`tests/test_tenant_isolation.py` and `tests/test_security.py`'s own
"guess another tenant's document id" test. The generic Attachment API
goes further: `entity_type`/`entity_id` are REQUIRED on every call
(including DELETE) so the owning object is re-resolved and
re-permission-checked every single time — an `Attachment`'s own internal
pk is never sufficient by itself (spec section 10).

## Signed URLs (spec section 68) — prepared for, not built

No object-storage backend with native presigned-URL support exists yet
(only `LocalStorageBackend`). The download flow already has the right
SHAPE for this to slot in later — `views.documents._stream_file` is the
ONE place bytes are ever returned; a future `S3StorageBackend` could add
a `generate_presigned_url()` method this function calls instead of
opening/streaming the file itself, with zero change to any permission/
tenant check that runs before it.

## Download headers (spec section 69)

Every download sets `Content-Disposition` (`attachment` by default),
the SNIFFED `Content-Type` (never the client's original, unvalidated
one), and `X-Content-Type-Options: nosniff`. `?inline=true` is honored
ONLY for an actual image (`File.is_image`) — a PDF/CSV/DOCX is ALWAYS
forced to download, never rendered inline in the browser, closing off
the stored-content-executing-as-HTML-in-the-viewer's-own-origin risk a
permissively-inlined arbitrary file type would otherwise open.

## Quota bypass (spec section 65) — see FILE_STORAGE.md

`select_for_update()`-locked reserve-before-write, verified under real
concurrent threads.

## Error handling (spec section 87)

Every service function raises `common.exceptions.exceptions.
ApplicationError` with a message safe to show a client — never a
filesystem path, a storage credential, or a stack trace. Unhandled
exceptions are caught by this project's existing
`custom_exception_handler` (Phase 01) and returned as a generic, safe
500, exactly like every other app.
