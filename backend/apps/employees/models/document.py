"""
EmployeeDocument (Phase 18 spec section 18) — mirrors
`apps.expenses.models.ExpenseAttachment` exactly: this project has no
real file-upload/object-storage architecture anywhere yet (still
deferred to "a future dedicated media-handling phase", per
`apps.products.models.ProductImage`'s own original Phase 06 decision),
so `file_url` is a URL the client already uploaded to, never a binary
blob in Postgres. `file_name`/`file_type`/`file_size` are client-
supplied metadata, still validated server-side (allowlisted extension/
MIME type, a size ceiling) even though the remote bytes can't be
inspected here — identical validation to `services/expenses/attachments.py`.

PRIVATE BY DEFAULT (spec's own explicit security requirement):
`EmployeeDocument` is only ever reachable through
`employees.document.view`/`.upload`/`.delete` — there is no public or
unauthenticated read path anywhere in this app.

`file` (Phase 23, apps.documents) is the OPTIONAL alternative to
`file_url` added by the new upload/storage system — see
`apps.products.models.ProductImage`'s own docstring for the identical
"both paths coexist permanently" reasoning. A new upload always ends up
PRIVATE (`apps.documents.choices.StorageVisibility.PRIVATE`) — an
employee document is never e-commerce-facing.
"""

from django.db import models

from .choices import EmployeeDocumentType


class EmployeeDocument(models.Model):
    employee = models.ForeignKey("employees.Employee", on_delete=models.CASCADE, related_name="documents")

    document_type = models.CharField(max_length=20, choices=EmployeeDocumentType.choices, default=EmployeeDocumentType.OTHER)
    title = models.CharField(max_length=255, blank=True)

    file_url = models.URLField(max_length=500, blank=True, help_text="Set for a legacy externally-hosted document — blank when `file` is set instead.")
    file = models.ForeignKey(
        "documents.File", null=True, blank=True, on_delete=models.PROTECT, related_name="employee_documents",
        help_text="Set when this document was uploaded through the ERP (Phase 23) — blank when `file_url` is set instead.",
    )
    file_name = models.CharField(max_length=255, blank=True)
    file_type = models.CharField(max_length=100, blank=True, help_text="MIME type, client-supplied — validated, never trusted blindly.")
    file_size = models.PositiveIntegerField(null=True, blank=True, help_text="Bytes, client-supplied — validated against a ceiling.")

    expiry_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)

    uploaded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(models.Q(file_url__gt="", file__isnull=True) | models.Q(file_url="", file__isnull=False)),
                name="employee_document_exactly_one_source",
            ),
        ]
        indexes = [models.Index(fields=["employee"]), models.Index(fields=["file"])]

    def __str__(self):
        return f"Document for {self.employee_id} ({self.title or self.file_name})"
