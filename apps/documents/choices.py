"""Controlled vocabularies (spec sections 6-8, 47)."""

from django.db import models


class StorageProvider(models.TextChoices):
    """spec section 25 — the architecture must not be tightly coupled to
    one provider. Only LOCAL has a real `StorageBackend` implementation
    this phase (`storage.py`); S3/R2 are schema values a future phase's
    new backend class can start using with zero migration."""

    LOCAL = "local", "Local Filesystem"
    S3 = "s3", "S3 / S3-Compatible"


class StorageVisibility(models.TextChoices):
    """spec sections 31-34 — the single most important classification on
    `File`: which of the two storage roots (see `storage.py`) it lives
    in, and therefore whether it can ever be reached by a bare URL."""

    PRIVATE = "private", "Private"
    PUBLIC = "public", "Public"


class FileRole(models.TextChoices):
    """spec sections 49-50 — a thumbnail is its own `File` row (same
    table, not a separate model), linked back to its original via
    `File.parent_file`. MEDIUM is a real, seeded value for a future
    phase to start generating without a migration; not produced yet
    (documented scope decision — see PRODUCT_MEDIA.md)."""

    ORIGINAL = "original", "Original"
    THUMBNAIL = "thumbnail", "Thumbnail"
    MEDIUM = "medium", "Medium"


class FileStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    DELETED = "deleted", "Deleted"  # soft-deleted — see services.delete_file


class DocumentType(models.TextChoices):
    """spec section 8. Only types a real generator/attachment path in
    this phase actually produces are documented as such in
    docs/documents/DOCUMENT_TYPES.md — every value is nonetheless a
    real, permanent catalog entry (never renamed/removed, Development
    Rule 18)."""

    PRODUCT_IMAGE = "product_image", "Product Image"
    PRODUCT_DOCUMENT = "product_document", "Product Document"

    SALES_INVOICE = "sales_invoice", "Sales Invoice"
    SALES_RECEIPT = "sales_receipt", "Sales Receipt"
    SALES_CREDIT_NOTE = "sales_credit_note", "Sales Credit Note"

    PURCHASE_ORDER = "purchase_order", "Purchase Order"
    PURCHASE_INVOICE = "purchase_invoice", "Purchase Invoice"
    PURCHASE_RECEIPT = "purchase_receipt", "Purchase Receipt"

    SUPPLIER_DOCUMENT = "supplier_document", "Supplier Document"
    CUSTOMER_DOCUMENT = "customer_document", "Customer Document"

    EXPENSE_RECEIPT = "expense_receipt", "Expense Receipt"

    EMPLOYEE_DOCUMENT = "employee_document", "Employee Document"

    BUSINESS_DOCUMENT = "business_document", "Business Document"

    ACCOUNTING_DOCUMENT = "accounting_document", "Accounting Document"

    REPORT_DOCUMENT = "report_document", "Report Document"

    OTHER = "other", "Other"


class DocumentStatus(models.TextChoices):
    """spec section 47. `FINAL` is the boundary Development Rule (below)
    hinges on — a FINAL financial document is never edited in place."""

    DRAFT = "draft", "Draft"
    GENERATED = "generated", "Generated"
    FINAL = "final", "Final"
    CANCELLED = "cancelled", "Cancelled"
    ARCHIVED = "archived", "Archived"

    @classmethod
    def immutable_statuses(cls):
        """spec section 46 — once here, a document's OWN file/content
        never changes again; a correction creates a NEW Document/version
        instead. See `services.replace_document_file`'s own guard."""
        return {cls.FINAL, cls.CANCELLED, cls.ARCHIVED}
