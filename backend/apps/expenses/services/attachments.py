"""
ExpenseAttachment service layer (Phase 16 spec section 19).

VALIDATION, NOT TRUST (spec's own explicit security requirements):
`file_name`/`file_type`/`file_size` are client-supplied metadata about
a file that was already uploaded elsewhere (see
`models/attachment.py`'s own docstring on the URL-referenced storage
decision) — this service still validates their SHAPE (an allowlisted
extension/MIME type, a sane size ceiling) even though it can't verify
the remote object's actual bytes. Rejects anything executable-looking
outright.
"""

import logging
import os

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import ExpenseAttachment

logger = logging.getLogger("erpfornepal.expenses")

# Receipts/invoices/bills only — never an executable or script.
ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic"}
ALLOWED_MIME_PREFIXES = ("image/", "application/pdf")
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB


def _validate_file_metadata(*, file_name, file_type, file_size):
    if file_name:
        ext = os.path.splitext(file_name)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise ApplicationError(f"File type '{ext or 'unknown'}' is not allowed. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}.")
    if file_type and not file_type.lower().startswith(ALLOWED_MIME_PREFIXES):
        raise ApplicationError(f"File type '{file_type}' is not allowed — only images and PDFs may be attached.")
    if file_size is not None and file_size > MAX_FILE_SIZE_BYTES:
        raise ApplicationError(f"File is too large ({file_size} bytes) — the limit is {MAX_FILE_SIZE_BYTES} bytes.")


@transaction.atomic
def add_expense_attachment(*, expense, file_url, file_name="", file_type="", file_size=None, description="", uploaded_by=None):
    _validate_file_metadata(file_name=file_name, file_type=file_type, file_size=file_size)

    attachment = ExpenseAttachment(
        expense=expense, file_url=file_url, file_name=file_name, file_type=file_type,
        file_size=file_size, description=description, uploaded_by=uploaded_by,
    )
    attachment.full_clean()
    attachment.save()
    logger.info("expenses.attachment_uploaded", extra={"attachment_id": attachment.pk, "expense_id": expense.pk})
    return attachment


@transaction.atomic
def delete_expense_attachment(*, attachment):
    attachment_id = attachment.pk
    expense_id = attachment.expense_id
    attachment.delete()
    logger.info("expenses.attachment_deleted", extra={"attachment_id": attachment_id, "expense_id": expense_id})
