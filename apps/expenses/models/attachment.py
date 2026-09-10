"""
ExpenseAttachment (Phase 16 spec section 19).

STORAGE DECISION (spec section 4 asks this be inspected first): this
project has NO real file-upload/object-storage architecture yet —
`apps.products.models.ProductImage` (Phase 06) is this codebase's own
precedent for "a receipt/document lives at a URL", explicitly deferring
actual upload handling (a storage backend, content-type/size validation
at upload time) to "a future dedicated media-handling phase". Phase 16
follows that SAME established pattern rather than building a one-off
S3/Cloudinary integration that doesn't exist anywhere else in this
project: `file_url` is a URL the client already uploaded to (whatever
storage that future phase standardizes on), never a binary blob stored
in Postgres (spec's own explicit instruction). `file_name`/`file_type`/
`file_size` are client-supplied METADATA only, validated for shape
(extension allowlist, a sane size ceiling) but never trusted as the
literal truth about the remote object — the same "never trust a
client-supplied value, validate server-side" discipline this project
applies everywhere else.

Not its own `TenantOwnedModel`/ledger-style direct tenant FK — like
`SalesOrderLine`/`POSCartItem`, tenant is reached via `expense.tenant`
(a plain FK-chain property), since an attachment is never queried
independently of its owning Expense at any real scale.
"""

from django.db import models


class ExpenseAttachment(models.Model):
    expense = models.ForeignKey("expenses.Expense", on_delete=models.CASCADE, related_name="attachments")

    file_url = models.URLField(max_length=500)
    file_name = models.CharField(max_length=255, blank=True)
    file_type = models.CharField(max_length=100, blank=True, help_text="MIME type, client-supplied — validated, never trusted blindly.")
    file_size = models.PositiveIntegerField(null=True, blank=True, help_text="Bytes, client-supplied — validated against a ceiling.")
    description = models.CharField(max_length=255, blank=True)

    uploaded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["expense"])]

    def __str__(self):
        return f"Attachment for {self.expense_id} ({self.file_name or self.file_url})"
