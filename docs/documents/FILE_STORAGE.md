# File Storage (Phase 23)

## Abstraction

```python
class StorageBackend(ABC):
    def generate_key(self, *, tenant_public_id, extension): ...
    def upload(self, *, key, content): ...
    def open(self, *, key): ...
    def delete(self, *, key): ...
    def exists(self, *, key): ...
    def size(self, *, key): ...
```

`LocalStorageBackend` (the only implementation this phase) wraps a plain
Django `FileSystemStorage` rooted at either `PRIVATE_STORAGE_ROOT` or
`PUBLIC_MEDIA_ROOT` (never both — see `DOCUMENT_ARCHITECTURE.md`).
`get_storage_backend(visibility)` is the ONLY way `services.py` ever
obtains one; nothing else in this project imports `storage.py`'s
internals directly.

## Adding S3/R2 later (spec section 25)

Add a `S3StorageBackend(StorageBackend)` class implementing the same six
methods, register it in `storage._build_backend()` alongside `LOCAL`,
and set `File.storage_provider = StorageProvider.S3` at upload time for
tenants configured that way. **Nothing else in this project changes** —
every caller already goes through `get_storage_backend(visibility,
provider)`, never a raw path.

## Storage keys (spec sections 26-27, 66)

```text
tenant/<tenant public_id>/<uuid4 hex>.<extension>
```

Never the original filename, never any user-supplied path segment —
`extension` comes from `constants.py`'s own allowlist for the SNIFFED
mime type, not from the client's filename. A UUID4 collision is
astronomically unlikely; `LocalStorageBackend.upload()` still checks
`exists()` first and raises rather than silently overwriting, on the
off chance one ever occurred. Path traversal is structurally impossible
— no path segment is ever built from anything a client controls.

## Checksums & duplicates (spec sections 28-29)

SHA-256, computed once per upload (`services.compute_checksum`, streamed
in 1MB chunks — never loads a whole large file into memory just to hash
it). A same-tenant duplicate (identical checksum, another ACTIVE `File`
row) is detected and logged (`documents.duplicate_file_detected`) —
**never automatically merged**: two different business records
(a customer's own uploaded ID photo and an employee's identical stock
photo, say) may legitimately reference identical bytes for entirely
unrelated reasons, and merging them would make deleting ONE reference
silently break the other.

## Quota (spec sections 64-65)

One `StorageUsage` row per business (`bytes_used`/`quota_bytes`,
default from `DEFAULT_TENANT_STORAGE_QUOTA_MB`). `services._reserve_quota`
locks that row (`select_for_update`) and checks room BEFORE the storage
write — verified under real concurrent threads
(`tests/test_quota.py::ConcurrentUploadQuotaTests`, the same real-thread
`TransactionTestCase` pattern `apps.loyalty`'s own Phase 20 concurrency
tests established) that 5 simultaneous uploads against a quota with room
for exactly one never let more than one through.
`services.reconcile_storage_usage` is a read-only diagnostic (sums every
ACTIVE `File`'s `file_size`) for comparison against the stored counter —
never an auto-correction, the same `LoyaltyAccount.points_balance`
precedent from Phase 20.

## Storage failure (spec section 95)

`services.upload_file` reserves quota, THEN writes to storage; if the
write raises, the quota reservation is released and a clean
`ApplicationError` is raised — no `File` row is ever created for a
failed write, and the caller's own transaction (a sale, an expense
approval, ...) is completely unaffected either way.

## Cleanup (spec sections 61-63, 76-80) — see DOCUMENT_RETENTION.md
