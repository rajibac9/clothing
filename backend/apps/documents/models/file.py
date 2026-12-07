"""
File — the metadata row for ONE physical object in storage (spec
section 6). The database NEVER stores file bytes (spec section 2) —
`storage_key` is a pointer into whichever `StorageBackend` (`storage.py`)
`storage_provider`/`visibility` names.

TENANT OWNERSHIP: direct `TenantOwnedModel`, the same high-volume,
directly-queried-ledger reasoning `PaymentTransaction`/`StockMovement`/
`Notification` already established — a file is looked up and quota-
summed by tenant constantly.

THUMBNAILS ARE ROWS IN THIS SAME TABLE (spec sections 49-50): `role`
(ORIGINAL/THUMBNAIL/MEDIUM) + `parent_file` (self-FK, null for an
ORIGINAL) rather than a second model — a thumbnail has EXACTLY the same
shape (storage key, mime type, size, dimensions) as any other file, so a
parallel `Thumbnail` model would duplicate every column here for no
benefit.

CHECKSUM (spec section 28): computed once at upload (`services.
upload_file`), used to detect (never silently auto-merge) duplicates —
see that function's own docstring for why automatic deduplication is
deliberately NOT implemented (spec section 29).

SOFT DELETE (spec section 61): `status=DELETED` first; the row and the
underlying storage object are only physically removed by
`tasks.cleanup_expired_documents` after every non-cleanup reference has
had a chance to notice (see that function's own docstring).
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel

from ..choices import FileRole, FileStatus, StorageProvider, StorageVisibility


class FileQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        return self.filter(tenant=tenant)

    def active(self):
        return self.filter(status=FileStatus.ACTIVE)


class FileManager(models.Manager):
    def get_queryset(self):
        return FileQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class File(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    uploaded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    original_filename = models.CharField(max_length=255, help_text="As supplied by the client — display only, never used to build a storage path.")
    storage_key = models.CharField(max_length=500, unique=True, editable=False)
    storage_provider = models.CharField(max_length=10, choices=StorageProvider.choices, default=StorageProvider.LOCAL)
    visibility = models.CharField(max_length=10, choices=StorageVisibility.choices, default=StorageVisibility.PRIVATE)

    mime_type = models.CharField(max_length=150, help_text="Server-SNIFFED from real content — see validators.py.")
    file_extension = models.CharField(max_length=10)
    file_size = models.PositiveBigIntegerField(help_text="Bytes.")
    checksum = models.CharField(max_length=64, db_index=True, help_text="SHA-256 hex digest of the file's bytes.")

    width = models.PositiveIntegerField(null=True, blank=True, help_text="Images only.")
    height = models.PositiveIntegerField(null=True, blank=True, help_text="Images only.")
    page_count = models.PositiveIntegerField(null=True, blank=True, help_text="PDFs only — not populated this phase (see FILE_STORAGE.md).")

    role = models.CharField(max_length=10, choices=FileRole.choices, default=FileRole.ORIGINAL)
    parent_file = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="derived_files")

    description = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=10, choices=FileStatus.choices, default=FileStatus.ACTIVE, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = FileManager()

    class Meta(TenantOwnedModel.Meta):
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["checksum"]),
            models.Index(fields=["parent_file"]),
        ]

    def __str__(self):
        return f"{self.original_filename} ({self.storage_key})"

    @property
    def is_image(self):
        return self.mime_type.startswith("image/")
