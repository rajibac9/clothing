"""
EmployeeDocument service layer — mirrors
apps.expenses.services.attachments exactly (same allowlist/size-ceiling
validation discipline). Documents-related content is never logged, only
ids/document_type.
"""

import logging
import os

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import EmployeeDocument

logger = logging.getLogger("erpfornepal.employees")

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".doc", ".docx"}
ALLOWED_MIME_PREFIXES = ("image/", "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument")
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB


def _validate_file_metadata(*, file_name, file_type, file_size):
    if file_name:
        ext = os.path.splitext(file_name)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise ApplicationError(f"File type '{ext or 'unknown'}' is not allowed. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}.")
    if file_type and not file_type.lower().startswith(ALLOWED_MIME_PREFIXES):
        raise ApplicationError(f"File type '{file_type}' is not allowed.")
    if file_size is not None and file_size > MAX_FILE_SIZE_BYTES:
        raise ApplicationError(f"File is too large ({file_size} bytes) — the limit is {MAX_FILE_SIZE_BYTES} bytes.")


@transaction.atomic
def add_employee_document(*, employee, file_url, file_name="", file_type="", file_size=None, uploaded_by=None, **fields):
    _validate_file_metadata(file_name=file_name, file_type=file_type, file_size=file_size)

    document = EmployeeDocument(
        employee=employee, file_url=file_url, file_name=file_name, file_type=file_type,
        file_size=file_size, uploaded_by=uploaded_by, **fields,
    )
    document.full_clean()
    document.save()
    logger.info("employees.document_uploaded", extra={"document_id": document.pk, "employee_id": employee.pk, "document_type": document.document_type})
    return document


@transaction.atomic
def delete_employee_document(*, document):
    document_id = document.pk
    employee_id = document.employee_id
    document.delete()
    logger.info("employees.document_deleted", extra={"document_id": document_id, "employee_id": employee_id})
