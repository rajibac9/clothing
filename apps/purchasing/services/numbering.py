"""
Transaction-safe document numbering (Phase 10 spec sections 5, 22).
Never `count() + 1` — two concurrent requests reading the same count
before either has inserted its row would generate the same number
twice. `select_for_update()` on the per-(tenant, document_type, period)
counter row serializes concurrent callers instead: the second one
simply waits for the first's transaction to commit (or roll back) before
it can even read the counter, so there is no window where two callers
observe the same `last_number`.
"""

from django.db import IntegrityError, transaction
from django.utils import timezone

from ..models import DocumentSequence


@transaction.atomic
def next_document_number(*, tenant, document_type, prefix, period_key=None):
    period_key = period_key or str(timezone.now().year)

    try:
        with transaction.atomic():
            DocumentSequence.objects.create(tenant=tenant, document_type=document_type, period_key=period_key, last_number=0)
    except IntegrityError:
        pass  # already exists — the row we're about to lock below

    sequence = DocumentSequence.objects.select_for_update().get(
        tenant=tenant, document_type=document_type, period_key=period_key
    )
    sequence.last_number += 1
    sequence.save(update_fields=["last_number"])
    return f"{prefix}-{period_key}-{sequence.last_number:06d}"
