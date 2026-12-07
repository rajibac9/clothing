"""
Attachment — generic file-to-record linking for the ERP records that
don't already have their own attachment model (spec sections 9-10).

`ExpenseAttachment` (Phase 16) and `EmployeeDocument` (Phase 18) are
DELIBERATELY NOT migrated onto this — they already work, have their own
tests, and Development Rule 101/102 ("do not rewrite existing modules
unnecessarily... do not duplicate business logic") applies just as much
to "don't introduce a SECOND attachment mechanism for something that
already has one" as it does to models. This app instead adds them an
OPTIONAL `file` FK to the new `File` model (see migrations) so a NEW
expense/employee attachment MAY reference a real uploaded file, while
every existing `file_url`-based row keeps working unchanged.

`Attachment` covers everything else: Supplier documents, Customer
documents, Purchase Order/Goods Receipt documents, Business documents —
entities with no attachment model of their own yet.

SECURITY (spec section 10 — "never assume that knowing an object ID
grants access"): `content_type`/`object_id` here are the Django
ContentType framework's OWN internal identifiers, and this model is
NEVER exposed to a client directly. Every API path that creates/reads an
`Attachment` (`views.py`) resolves the OWNING object FIRST — via an
explicit `registry.ATTACHABLE_MODELS` allowlist keyed by a plain string
(`"SUPPLIER"`, `"CUSTOMER"`, ...) and the object's own `public_id` (never
its internal pk, and never a raw `content_type_id` from the client) —
and only then looks up/creates the matching `Attachment` row scoped to
that resolved object's tenant. A client can never reach an
`Attachment` for a model that isn't in the allowlist, and never for an
object it hasn't already proven (via that object's own tenant-scoped
lookup) it may see.

Plain `models.Model`, not `TenantOwnedModel` — tenant is reached through
whichever object `content_object` resolves to (a Supplier/Customer/
PurchaseOrder/... each already tenant- or business-owned); a second,
independently-settable tenant column here could only ever agree with
the owning object's or be a bug.
"""

from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.db import models


class Attachment(models.Model):
    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveBigIntegerField()
    content_object = GenericForeignKey("content_type", "object_id")

    file = models.ForeignKey("documents.File", on_delete=models.PROTECT, related_name="attachments")
    label = models.CharField(max_length=150, blank=True)

    uploaded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["content_type", "object_id"]),
        ]

    def __str__(self):
        return f"Attachment on {self.content_type}#{self.object_id} ({self.file_id})"
