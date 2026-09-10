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
"""

from django.db import models

from .choices import EmployeeDocumentType


class EmployeeDocument(models.Model):
    employee = models.ForeignKey("employees.Employee", on_delete=models.CASCADE, related_name="documents")

    document_type = models.CharField(max_length=20, choices=EmployeeDocumentType.choices, default=EmployeeDocumentType.OTHER)
    title = models.CharField(max_length=255, blank=True)

    file_url = models.URLField(max_length=500)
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
        indexes = [models.Index(fields=["employee"])]

    def __str__(self):
        return f"Document for {self.employee_id} ({self.title or self.file_name})"
