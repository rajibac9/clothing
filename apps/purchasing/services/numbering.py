"""
Transaction-safe document numbering (Phase 10 spec sections 5, 22).
Never `count() + 1` — two concurrent requests reading the same count
before either has inserted its row would generate the same number
twice. `select_for_update()` on the per-(tenant, document_type, period)
counter row serializes concurrent callers instead: the second one
simply waits for the first's transaction to commit (or roll back) before
it can even read the counter, so there is no window where two callers
observe the same `last_number`.

PREFIX OVERRIDE (Phase 24 spec sections 36-39, Development Rule 62 — a
later phase adding an optional capability to an earlier phase's own
function): `apps.settings.services.resolve_document_prefix` is consulted
here so EVERY caller (Sales/Purchasing/Expenses/Returns/Customers, all
of which already call this exact function) picks up a tenant's own
configured prefix automatically, with zero change to any of their own
thin wrapper functions. Falls back to the caller's own hardcoded
`prefix` argument whenever no override is configured — this function's
behavior for a tenant that never touches Settings is completely
unchanged. Changing a prefix can never collide with or renumber an
already-issued document: `DocumentSequence`'s own counter is keyed by
`document_type`, never by the prefix string.
"""

from django.db import IntegrityError, transaction
from django.utils import timezone

from ..models import DocumentSequence


@transaction.atomic
def next_document_number(*, tenant, document_type, prefix, period_key=None):
    from apps.settings.services import resolve_document_prefix

    prefix = resolve_document_prefix(tenant=tenant, document_type=document_type, default_prefix=prefix)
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
