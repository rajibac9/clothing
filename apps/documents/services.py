"""
Service layer — the ONLY place a `File`/`Document`/`Attachment` row is
ever created or a storage object ever written/deleted (mirrors
`apps.loyalty.services.ledger._post_transaction`'s "one sanctioned entry
point" discipline, and `apps.notifications.services`'s own from Phase 22).
"""

import hashlib
import io
import logging

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from PIL import Image

from common.exceptions.exceptions import ApplicationError

from .choices import DocumentStatus, FileRole, FileStatus, StorageVisibility
from .constants import CHUNK_SIZE, THUMBNAIL_SIZE
from .models import Attachment, Document, DocumentFile, File, StorageUsage
from .resolvers import resolve_business
from .storage import get_storage_backend
from .validators import extension_for_mime_type, validate_upload

logger = logging.getLogger("erpfornepal.documents")


def compute_checksum(uploaded_file):
    uploaded_file.seek(0)
    hasher = hashlib.sha256()
    for chunk in iter(lambda: uploaded_file.read(CHUNK_SIZE), b""):
        hasher.update(chunk)
    uploaded_file.seek(0)
    return hasher.hexdigest()


# ---------------------------------------------------------------------------
# Storage quota (spec sections 64-65)
# ---------------------------------------------------------------------------

def get_or_create_storage_usage(business):
    usage, _ = StorageUsage.objects.get_or_create(business=business)
    return usage


@transaction.atomic
def _reserve_quota(business, additional_bytes):
    """Locks the business's OWN usage row for the duration of the upload
    (spec section 65 — 'prevent quota bypass through concurrent
    uploads') and raises BEFORE any storage write happens if it would
    push the business over its limit."""
    usage, _ = StorageUsage.objects.select_for_update().get_or_create(business=business)
    if not usage.has_room_for(additional_bytes):
        raise ApplicationError("This business has reached its storage quota. Contact an administrator to increase it.")
    usage.bytes_used += additional_bytes
    usage.save(update_fields=["bytes_used", "updated_at"])
    return usage


def _release_quota(business, freed_bytes):
    with transaction.atomic():
        usage = StorageUsage.objects.select_for_update().filter(business=business).first()
        if usage is None:
            return
        usage.bytes_used = max(0, usage.bytes_used - freed_bytes)
        usage.save(update_fields=["bytes_used", "updated_at"])


def reconcile_storage_usage(business):
    """Read-only diagnostic (spec section 64) — recomputes actual bytes
    used from every ACTIVE `File` row, for comparison against the stored
    counter. Never auto-corrects — see `models.StorageUsage`'s own
    docstring for why."""
    actual = File.objects.filter(tenant=business.tenant, status=FileStatus.ACTIVE).aggregate(total=Sum("file_size"))["total"] or 0
    stored = get_or_create_storage_usage(business).bytes_used
    return {"stored": stored, "actual": actual, "matches": stored == actual}


# ---------------------------------------------------------------------------
# File upload/delete — the one insert/mutate point
# ---------------------------------------------------------------------------

@transaction.atomic
def upload_file(*, tenant, uploaded_by, uploaded_file, allowed_mime_types, max_size, visibility=StorageVisibility.PRIVATE):
    """Validates, checksums, reserves quota, writes to storage, and
    creates the `File` row — in that order, so a failure at any step
    before the storage write leaves NOTHING behind (spec section 87:
    never a half-created record)."""
    business = resolve_business(tenant)
    if business is None:
        raise ApplicationError("This tenant has no business profile configured yet.")

    mime_type = validate_upload(uploaded_file=uploaded_file, allowed_mime_types=allowed_mime_types, max_size=max_size)
    checksum = compute_checksum(uploaded_file)
    extension = extension_for_mime_type(mime_type, allowed_mime_types)

    _reserve_quota(business, uploaded_file.size)

    backend = get_storage_backend(visibility)
    storage_key = backend.generate_key(tenant_public_id=tenant.public_id, extension=extension)
    uploaded_file.seek(0)
    try:
        backend.upload(key=storage_key, content=uploaded_file)
    except Exception:
        _release_quota(business, uploaded_file.size)
        raise ApplicationError("Storage is currently unavailable. Please try again shortly.")

    width = height = None
    if mime_type.startswith("image/"):
        uploaded_file.seek(0)
        with Image.open(io.BytesIO(uploaded_file.read())) as image:
            width, height = image.size
        uploaded_file.seek(0)

    file_obj = File.objects.create(
        tenant=tenant,
        uploaded_by=uploaded_by,
        original_filename=getattr(uploaded_file, "name", "upload")[:255],
        storage_key=storage_key,
        visibility=visibility,
        mime_type=mime_type,
        file_extension=extension,
        file_size=uploaded_file.size,
        checksum=checksum,
        width=width,
        height=height,
    )
    logger.info("documents.file_uploaded", extra={"file_id": file_obj.pk, "tenant_id": tenant.pk, "mime_type": mime_type, "size": uploaded_file.size})

    duplicate = File.objects.filter(tenant=tenant, checksum=checksum, status=FileStatus.ACTIVE).exclude(pk=file_obj.pk).exists()
    if duplicate:
        # spec sections 28-29: detected, logged, never auto-merged —
        # different records may legitimately reference identical bytes.
        logger.info("documents.duplicate_file_detected", extra={"file_id": file_obj.pk, "checksum": checksum})

    return file_obj


def generate_thumbnail(original_file):
    """spec sections 49-50. Only for images; a no-op (returns `None`)
    for anything else. The thumbnail is its OWN `File` row —
    `role=THUMBNAIL`, `parent_file=original_file` — sharing the
    original's `visibility` (a public product image's thumbnail is
    public too; a private document's thumbnail, if it ever needs one,
    stays private)."""
    if not original_file.is_image:
        return None
    existing = File.objects.filter(parent_file=original_file, role=FileRole.THUMBNAIL, status=FileStatus.ACTIVE).first()
    if existing is not None:
        return existing

    backend = get_storage_backend(original_file.visibility)
    with backend.open(key=original_file.storage_key) as source:
        with Image.open(source) as image:
            image = image.convert("RGB") if image.mode not in ("RGB", "RGBA") else image
            image.thumbnail(THUMBNAIL_SIZE)
            buffer = io.BytesIO()
            save_format = "PNG" if original_file.mime_type == "image/png" else "JPEG"
            image.save(buffer, format=save_format)
            buffer.seek(0)
            thumb_bytes = buffer.getvalue()

    business = resolve_business(original_file.tenant)
    _reserve_quota(business, len(thumb_bytes))
    extension = "png" if save_format == "PNG" else "jpg"
    storage_key = backend.generate_key(tenant_public_id=original_file.tenant.public_id, extension=extension)
    backend.upload(key=storage_key, content=io.BytesIO(thumb_bytes))

    with Image.open(io.BytesIO(thumb_bytes)) as thumb_image:
        width, height = thumb_image.size

    thumbnail = File.objects.create(
        tenant=original_file.tenant,
        uploaded_by=original_file.uploaded_by,
        original_filename=f"thumb_{original_file.original_filename}"[:255],
        storage_key=storage_key,
        visibility=original_file.visibility,
        mime_type=f"image/{save_format.lower()}",
        file_extension=extension,
        file_size=len(thumb_bytes),
        checksum=hashlib.sha256(thumb_bytes).hexdigest(),
        width=width,
        height=height,
        role=FileRole.THUMBNAIL,
        parent_file=original_file,
    )
    logger.info("documents.thumbnail_generated", extra={"file_id": thumbnail.pk, "original_file_id": original_file.pk})
    return thumbnail


def is_file_referenced(file_obj, *, exclude_attachment_id=None):
    """spec sections 17, 62 — checked before a file is actually removed
    from storage. Every model that can point at a `File` is listed here
    explicitly (never a generic/reflective scan) so this stays correct
    as new referrers are added."""
    from apps.employees.models import EmployeeDocument
    from apps.expenses.models import ExpenseAttachment
    from apps.products.models import ProductImage, ProductVariantImage

    if Document.objects.filter(file=file_obj).exists():
        return True
    if DocumentFile.objects.filter(file=file_obj).exists():
        return True
    attachments = Attachment.objects.filter(file=file_obj)
    if exclude_attachment_id is not None:
        attachments = attachments.exclude(pk=exclude_attachment_id)
    if attachments.exists():
        return True
    if ProductImage.objects.filter(file=file_obj).exists():
        return True
    if ProductVariantImage.objects.filter(file=file_obj).exists():
        return True
    if ExpenseAttachment.objects.filter(file=file_obj).exists():
        return True
    if EmployeeDocument.objects.filter(file=file_obj).exists():
        return True
    if File.objects.filter(parent_file=file_obj, status=FileStatus.ACTIVE).exists():
        return True
    return False


def soft_delete_file(file_obj):
    """Marks the row DELETED and releases its share of the tenant's
    quota immediately (spec section 61) — the underlying storage object
    itself is only physically removed later, by `tasks.
    cleanup_deleted_files`, giving any in-flight request already
    holding a download URL a grace window rather than a sudden 404."""
    if file_obj.status == FileStatus.DELETED:
        return file_obj
    file_obj.status = FileStatus.DELETED
    file_obj.deleted_at = timezone.now()
    file_obj.save(update_fields=["status", "deleted_at", "updated_at"])
    business = resolve_business(file_obj.tenant)
    if business is not None:
        _release_quota(business, file_obj.file_size)
    logger.info("documents.file_deleted", extra={"file_id": file_obj.pk})
    return file_obj


def permanently_delete_file(file_obj):
    """Physically removes the storage object and the row — called only
    by the cleanup task, only after `deleted_at` is older than the
    configured grace period, and only if nothing references it any
    more (spec sections 62-63)."""
    backend = get_storage_backend(file_obj.visibility)
    backend.delete(key=file_obj.storage_key)
    file_obj.delete()


def expire_temporary_file(file_obj):
    """For a disposable export (spec section 80 — a REPORT_DOCUMENT past
    its retention window) ONLY: soft-deletes the metadata AND removes
    the storage bytes immediately, without waiting for the normal
    grace-period + reference check `permanently_delete_file` requires.
    The `File` ROW is deliberately kept (status=DELETED) — its owning
    `Document` stays a real historical record; only the disposable bytes
    are reclaimed. Never call this on anything but a temporary document's
    own file — `Document.file` itself would otherwise perpetually count
    as an unresolvable 'still referenced' for `is_file_referenced`."""
    soft_delete_file(file_obj)
    backend = get_storage_backend(file_obj.visibility)
    backend.delete(key=file_obj.storage_key)
    logger.info("documents.temporary_file_expired", extra={"file_id": file_obj.pk})


# ---------------------------------------------------------------------------
# Document lifecycle
# ---------------------------------------------------------------------------

@transaction.atomic
def create_document(*, tenant, document_type, title, file_obj, created_by, description="", status=DocumentStatus.GENERATED, reference_number="", entity_type="", entity_id=""):
    document = Document.objects.create(
        tenant=tenant, document_type=document_type, title=title, description=description,
        status=status, file=file_obj, reference_number=reference_number,
        entity_type=entity_type, entity_id=str(entity_id) if entity_id else "",
        created_by=created_by, updated_by=created_by,
    )
    DocumentFile.objects.create(document=document, file=file_obj, version=1, created_by=created_by)
    if status == DocumentStatus.FINAL:
        document.finalized_at = timezone.now()
        document.save(update_fields=["finalized_at", "updated_at"])
    logger.info("documents.document_created", extra={"document_id": document.pk, "document_type": document_type})
    return document


@transaction.atomic
def replace_document_file(*, document, new_file, actor):
    if document.status in DocumentStatus.immutable_statuses():
        raise ApplicationError(
            f"A {document.get_status_display().lower()} document's file cannot be replaced — "
            "generate a new document/correction instead (spec section 46)."
        )
    next_version = (document.file_versions.first().version + 1) if document.file_versions.exists() else 1
    DocumentFile.objects.create(document=document, file=new_file, version=next_version, created_by=actor)
    document.file = new_file
    document.updated_by = actor
    document.save(update_fields=["file", "updated_by", "updated_at"])
    logger.info("documents.document_file_replaced", extra={"document_id": document.pk, "version": next_version})
    return document


def finalize_document(*, document, actor):
    if document.status == DocumentStatus.FINAL:
        return document
    document.status = DocumentStatus.FINAL
    document.finalized_at = timezone.now()
    document.updated_by = actor
    document.save(update_fields=["status", "finalized_at", "updated_by", "updated_at"])
    return document


def cancel_document(*, document, actor):
    document.status = DocumentStatus.CANCELLED
    document.updated_by = actor
    document.save(update_fields=["status", "updated_by", "updated_at"])
    return document


def archive_document(*, document, actor):
    document.status = DocumentStatus.ARCHIVED
    document.archived_at = timezone.now()
    document.updated_by = actor
    document.save(update_fields=["status", "archived_at", "updated_by", "updated_at"])
    return document


def delete_document(*, document):
    """spec section 61 — an ordinary (never-finalized) DRAFT document
    may be hard-deleted; anything past DRAFT is archived instead, never
    physically removed."""
    if document.status != DocumentStatus.DRAFT:
        raise ApplicationError("Only a DRAFT document can be deleted outright — archive it instead.")
    document.delete()


# ---------------------------------------------------------------------------
# Generic attachments (spec sections 9-10, 55)
# ---------------------------------------------------------------------------

def resolve_attachable_object(*, tenant, entity_type, entity_id):
    """`entity_type` not in the allowlist is a client mistake (400,
    `ApplicationError`); a well-formed `entity_id` that doesn't resolve
    within THIS tenant is Development Rule 12's own "404, never leak
    whether it exists elsewhere" (`rest_framework.exceptions.NotFound`)
    — the two are deliberately different exception types/status codes."""
    from django.core.exceptions import ObjectDoesNotExist
    from rest_framework.exceptions import NotFound

    from .registry import get_attachable_entry

    entry = get_attachable_entry(entity_type)
    if entry is None:
        raise ApplicationError(f"'{entity_type}' does not support attachments.")
    try:
        return entry["lookup"](tenant, entity_id), entry
    except ObjectDoesNotExist:
        raise NotFound("The requested record was not found.")


@transaction.atomic
def attach_file(*, tenant, entity_type, entity_id, uploaded_by, uploaded_file, label=""):
    from django.contrib.contenttypes.models import ContentType

    from .constants import DOCUMENT_MIME_TYPES, MAX_DOCUMENT_FILE_SIZE

    obj, entry = resolve_attachable_object(tenant=tenant, entity_type=entity_type, entity_id=entity_id)
    file_obj = upload_file(
        tenant=tenant, uploaded_by=uploaded_by, uploaded_file=uploaded_file,
        allowed_mime_types=DOCUMENT_MIME_TYPES, max_size=MAX_DOCUMENT_FILE_SIZE, visibility=StorageVisibility.PRIVATE,
    )
    attachment = Attachment.objects.create(
        content_type=ContentType.objects.get_for_model(entry["model"]),
        object_id=obj.pk, file=file_obj, label=label, uploaded_by=uploaded_by,
    )
    logger.info("documents.attachment_created", extra={"attachment_id": attachment.pk, "entity_type": entity_type})
    return attachment


def list_attachments(*, tenant, entity_type, entity_id):
    from django.contrib.contenttypes.models import ContentType

    obj, entry = resolve_attachable_object(tenant=tenant, entity_type=entity_type, entity_id=entity_id)
    content_type = ContentType.objects.get_for_model(entry["model"])
    return Attachment.objects.filter(content_type=content_type, object_id=obj.pk).select_related("file", "uploaded_by")


@transaction.atomic
def remove_attachment(*, attachment):
    file_obj = attachment.file
    attachment.delete()
    if not is_file_referenced(file_obj):
        soft_delete_file(file_obj)


# ---------------------------------------------------------------------------
# Document generation (spec sections 35-42) — thin orchestration over
# document_generators.py's pure PDF rendering + the upload/Document
# pipeline above. Idempotent per (document_type, source record): calling
# this twice for the SAME confirmed sale returns the ALREADY-generated
# document rather than creating a duplicate FINAL financial record.
# ---------------------------------------------------------------------------

def _existing_generated_document(*, tenant, document_type, entity_type, entity_id):
    return Document.objects.filter(
        tenant=tenant, document_type=document_type, entity_type=entity_type, entity_id=str(entity_id)
    ).exclude(status=DocumentStatus.CANCELLED).first()


@transaction.atomic
def _store_generated_pdf(*, tenant, document_type, pdf_bytes, filename, title, reference_number, entity_type, entity_id, actor):
    from django.core.files.base import ContentFile

    from .constants import MAX_GENERATED_DOCUMENT_SIZE

    content_file = ContentFile(pdf_bytes, name=filename)
    file_obj = upload_file(
        tenant=tenant, uploaded_by=actor, uploaded_file=content_file,
        allowed_mime_types={"application/pdf": [".pdf"]}, max_size=MAX_GENERATED_DOCUMENT_SIZE,
        visibility=StorageVisibility.PRIVATE,
    )
    document = create_document(
        tenant=tenant, document_type=document_type, title=title, file_obj=file_obj, created_by=actor,
        status=DocumentStatus.FINAL, reference_number=reference_number, entity_type=entity_type, entity_id=entity_id,
    )
    logger.info("documents.document_generated", extra={"document_id": document.pk, "document_type": document_type})
    return document


def _resolve_document_settings_for(*, business, branch):
    """Phase 24's own `DocumentSettings` (business default, or that
    branch's override) — an OPTIONAL, additive lookup (Development Rule
    62): if `apps.settings` is ever unavailable for any reason, PDF
    generation still works exactly as it did before Phase 24 existed
    (every section shown, no custom footer/terms)."""
    if business is None:
        return None
    try:
        from apps.settings.services import resolve_document_settings
    except ImportError:
        return None
    return resolve_document_settings(business=business, branch=branch)


def generate_invoice_document(*, sales_order, actor, language="en"):
    from .choices import DocumentType
    from .document_generators import generate_invoice_pdf

    existing = _existing_generated_document(
        tenant=sales_order.tenant, document_type=DocumentType.SALES_INVOICE, entity_type="SALES_ORDER", entity_id=sales_order.public_id
    )
    if existing is not None:
        return existing
    if sales_order.status == "draft":
        raise ApplicationError("Cannot generate an invoice for a draft sale — confirm it first.")

    business = resolve_business(sales_order.tenant)
    document_settings = _resolve_document_settings_for(business=business, branch=sales_order.branch)
    pdf_bytes = generate_invoice_pdf(sales_order=sales_order, tenant=sales_order.tenant, business=business, language=language, document_settings=document_settings)
    return _store_generated_pdf(
        tenant=sales_order.tenant, document_type=DocumentType.SALES_INVOICE, pdf_bytes=pdf_bytes,
        filename=f"invoice-{sales_order.order_number}.pdf", title=f"Invoice {sales_order.order_number}",
        reference_number=sales_order.order_number, entity_type="SALES_ORDER", entity_id=sales_order.public_id, actor=actor,
    )


def generate_receipt_document(*, sales_order, actor, language="en"):
    from .choices import DocumentType
    from .document_generators import generate_receipt_pdf

    existing = _existing_generated_document(
        tenant=sales_order.tenant, document_type=DocumentType.SALES_RECEIPT, entity_type="SALES_ORDER", entity_id=sales_order.public_id
    )
    if existing is not None:
        return existing
    if sales_order.status == "draft":
        raise ApplicationError("Cannot generate a receipt for a draft sale — confirm it first.")

    business = resolve_business(sales_order.tenant)
    document_settings = _resolve_document_settings_for(business=business, branch=sales_order.branch)
    pdf_bytes = generate_receipt_pdf(sales_order=sales_order, tenant=sales_order.tenant, business=business, language=language, document_settings=document_settings)
    return _store_generated_pdf(
        tenant=sales_order.tenant, document_type=DocumentType.SALES_RECEIPT, pdf_bytes=pdf_bytes,
        filename=f"receipt-{sales_order.order_number}.pdf", title=f"Receipt {sales_order.order_number}",
        reference_number=sales_order.order_number, entity_type="SALES_ORDER", entity_id=sales_order.public_id, actor=actor,
    )


def generate_purchase_order_document(*, purchase_order, actor, language="en"):
    from .choices import DocumentType
    from .document_generators import generate_purchase_order_pdf

    existing = _existing_generated_document(
        tenant=purchase_order.tenant, document_type=DocumentType.PURCHASE_ORDER, entity_type="PURCHASE_ORDER", entity_id=purchase_order.public_id
    )
    if existing is not None:
        return existing
    if purchase_order.status == "draft":
        raise ApplicationError("Cannot generate a purchase order document while it's still a draft — submit it first.")

    business = resolve_business(purchase_order.tenant)
    pdf_bytes = generate_purchase_order_pdf(purchase_order=purchase_order, tenant=purchase_order.tenant, business=business, language=language)
    return _store_generated_pdf(
        tenant=purchase_order.tenant, document_type=DocumentType.PURCHASE_ORDER, pdf_bytes=pdf_bytes,
        filename=f"po-{purchase_order.po_number}.pdf", title=f"Purchase Order {purchase_order.po_number}",
        reference_number=purchase_order.po_number, entity_type="PURCHASE_ORDER", entity_id=purchase_order.public_id, actor=actor,
    )


def generate_credit_note_document(*, sales_return, actor, language="en"):
    from .choices import DocumentType
    from .document_generators import generate_credit_note_pdf

    existing = _existing_generated_document(
        tenant=sales_return.tenant, document_type=DocumentType.SALES_CREDIT_NOTE, entity_type="SALES_RETURN", entity_id=sales_return.public_id
    )
    if existing is not None:
        return existing
    if sales_return.status != "completed":
        raise ApplicationError("A credit note can only be generated once the return is completed.")

    business = resolve_business(sales_return.tenant)
    pdf_bytes = generate_credit_note_pdf(sales_return=sales_return, tenant=sales_return.tenant, business=business, language=language)
    return _store_generated_pdf(
        tenant=sales_return.tenant, document_type=DocumentType.SALES_CREDIT_NOTE, pdf_bytes=pdf_bytes,
        filename=f"credit-note-{sales_return.return_number}.pdf", title=f"Credit Note {sales_return.return_number}",
        reference_number=sales_return.return_number, entity_type="SALES_RETURN", entity_id=sales_return.public_id, actor=actor,
    )
