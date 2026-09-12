"""
Plain, directly-callable functions (spec section 52) — no Celery/task
queue exists anywhere in this project (see `apps.notifications.tasks`'s
own module docstring from Phase 22, the established precedent this
follows exactly): called today by management commands a cron entry
runs; a future real task queue can register these unchanged.
"""

import logging

from django.conf import settings
from django.utils import timezone

from .choices import DocumentStatus, DocumentType, FileStatus
from .models import Document, File
from .services import is_file_referenced, permanently_delete_file

logger = logging.getLogger("erpfornepal.documents")

# spec section 80 — a generated report/export is a TEMPORARY document,
# distinct from a real business record (invoice/receipt/PO/credit note),
# which is never auto-expired.
TEMPORARY_DOCUMENT_TYPES = frozenset({DocumentType.REPORT_DOCUMENT})

# spec section 62 — how long a soft-deleted file waits before its
# storage object is actually removed, giving an in-flight download URL
# (or a request that raced the delete) a grace window.
DELETED_FILE_GRACE_PERIOD_DAYS = 7


def cleanup_deleted_files():
    """Physically removes storage objects for `File` rows soft-deleted
    more than `DELETED_FILE_GRACE_PERIOD_DAYS` ago — re-checking
    references at cleanup time too, since something could have started
    referencing a file again in between (spec section 62)."""
    cutoff = timezone.now() - timezone.timedelta(days=DELETED_FILE_GRACE_PERIOD_DAYS)
    candidates = File.objects.filter(status=FileStatus.DELETED, deleted_at__lt=cutoff)
    removed = 0
    for file_obj in candidates:
        if is_file_referenced(file_obj):
            logger.warning("documents.cleanup_skipped_still_referenced", extra={"file_id": file_obj.pk})
            continue
        permanently_delete_file(file_obj)
        removed += 1
    logger.info("documents.cleanup_deleted_files_ran", extra={"removed": removed})
    return removed


def cleanup_expired_temporary_documents():
    """spec section 80 — a REPORT_DOCUMENT export past its retention
    window is soft-deleted (not the Document row itself, which stays as
    a historical record with `status=ARCHIVED`, but its underlying
    `File`), never a real financial document."""
    cutoff = timezone.now() - timezone.timedelta(days=settings.TEMPORARY_DOCUMENT_RETENTION_DAYS)
    expired = Document.objects.filter(
        document_type__in=TEMPORARY_DOCUMENT_TYPES, created_at__lt=cutoff
    ).exclude(status=DocumentStatus.ARCHIVED)
    count = 0
    for document in expired:
        from .services import archive_document, expire_temporary_file

        if document.file_id:
            expire_temporary_file(document.file)
        archive_document(document=document, actor=None)
        count += 1
    logger.info("documents.cleanup_expired_temporary_documents_ran", extra={"count": count})
    return count


def detect_orphan_files():
    """spec section 63 — a scheduled REPORT, never an automatic delete:
    every ACTIVE `File` with no reference anywhere (see `services.
    is_file_referenced`) that ISN'T already queued for the normal
    soft-delete grace period. Returns the list for a human/ops process
    to review; does not touch the database."""
    orphans = []
    for file_obj in File.objects.filter(status=FileStatus.ACTIVE).iterator():
        if not is_file_referenced(file_obj):
            orphans.append(file_obj.pk)
    logger.info("documents.orphan_scan_ran", extra={"orphan_count": len(orphans)})
    return orphans
