"""
DocumentSequence — a transaction-safe, per-tenant, per-document-type,
per-period counter (Phase 10 spec sections 5, 22). No document-numbering
utility existed anywhere in this project before Phase 10 (Phases 01-09
introduced no human-readable sequential document numbers), so this is a
new, generic utility rather than a reuse of an existing one — built
generic on purpose (`document_type` is a free string, not an enum tied
to Purchasing) so a future phase needing its own sequential numbers
(e.g. Sales invoices) can reuse this exact table instead of building a
second one. Deliberately NOT moved to `common/` the way
`validate_quantity_precision` was in Phase 09: `common` is a plain
Python package, not a registered Django app (no migrations of its own),
and turning it into one just to host this single model would be the
kind of architecture change Phase 10's own instructions explicitly warn
against ("do not redesign... unless there is a real conflict"). It
lives here, in the first app that actually needs it, exactly the same
way `apps.inventory` was where `validate_quantity_precision` started.
"""

from django.db import models


class DocumentSequence(models.Model):
    tenant = models.ForeignKey("tenants.Tenant", on_delete=models.CASCADE, related_name="document_sequences")
    document_type = models.CharField(max_length=30, help_text="e.g. 'purchase_order', 'goods_receipt'.")
    period_key = models.CharField(max_length=10, help_text="e.g. the calendar year '2026' — numbers reset per period.")
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["tenant", "document_type", "period_key"], name="unique_document_sequence"),
        ]

    def __str__(self):
        return f"{self.document_type}/{self.period_key} @ {self.tenant_id} -> {self.last_number}"
