"""
Document — a business record that references one or more files (spec
section 7), distinct from a bare `File` (spec section 5's own
File-vs-Document distinction). This is the ONE model
`apps/documents/views.py`'s primary CRUD surface (`/api/v1/documents/`)
addresses; `File` itself is never directly exposed as its own top-level
resource (see this app's own `DOCUMENT_ARCHITECTURE.md`).

NUMBERING (spec section 41 — "do not generate document numbers
independently in multiple modules"): `reference_number` is a SNAPSHOT of
whatever number the SOURCE record already owns (`SalesOrder.order_number`,
`PurchaseOrder.po_number`, `SalesReturn.return_number`, ...) — this app
never runs its own sequence. A `Document` with no source record (a
manually-uploaded supplier contract, say) simply has a blank
`reference_number`.

VERSIONING (spec section 45): `DocumentFile` is a through-table recording
EVERY file this document has ever pointed at, each with its own
`version` integer — `Document.file` always points at the CURRENT one.
Regenerating a document creates a NEW `DocumentFile` row (never edits an
old one) and, once the document has reached an IMMUTABLE status
(`DocumentStatus.immutable_statuses()`), `services.replace_document_file`
refuses outright — see that function's own docstring and Development
Rule (README) on financial-document immutability (spec section 46).
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel

from ..choices import DocumentStatus, DocumentType


class DocumentQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        return self.filter(tenant=tenant)


class DocumentManager(models.Manager):
    def get_queryset(self):
        return DocumentQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class Document(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    document_type = models.CharField(max_length=30, choices=DocumentType.choices, db_index=True)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=DocumentStatus.choices, default=DocumentStatus.DRAFT, db_index=True)

    file = models.ForeignKey("documents.File", null=True, blank=True, on_delete=models.PROTECT, related_name="current_for_documents")
    reference_number = models.CharField(max_length=32, blank=True, help_text="Snapshot of the SOURCE record's own number — never independently generated.")

    # Generic, DISPLAY-ONLY reference to whichever business record this
    # document is about (spec section 9) — deliberately NOT a
    # GenericForeignKey: nothing ever needs to query "all Documents for
    # this SalesOrder" through this field (that's `Attachment`'s job,
    # see attachment.py's own docstring); this is purely so a Document
    # list/detail response can show what it's about without a second
    # round trip, mirroring `apps.notifications.models.Notification`'s
    # own `entity_type`/`entity_id` precedent from Phase 22.
    entity_type = models.CharField(max_length=50, blank=True)
    entity_id = models.CharField(max_length=64, blank=True, help_text="The related record's public_id, never its internal pk.")

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    finalized_at = models.DateTimeField(null=True, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    objects = DocumentManager()

    class Meta(TenantOwnedModel.Meta):
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["tenant", "document_type"]),
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["entity_type", "entity_id"]),
        ]

    def __str__(self):
        return f"{self.get_document_type_display()}: {self.title}"


class DocumentFile(models.Model):
    """One row per file a `Document` has ever pointed at — the version
    history (spec section 45). Plain `models.Model`, not `TenantOwnedModel`
    — tenant is reached through `document.tenant`, the same "detail row,
    not an independent ledger" reasoning `SalesOrderLine`/`NotificationDelivery`
    already established."""

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="file_versions")
    file = models.ForeignKey("documents.File", on_delete=models.PROTECT, related_name="+")
    version = models.PositiveIntegerField()
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-version"]
        constraints = [
            models.UniqueConstraint(fields=["document", "version"], name="unique_document_file_version"),
        ]
        indexes = [models.Index(fields=["document"])]

    def __str__(self):
        return f"{self.document_id} v{self.version}"
