"""
DocumentPrefix (spec sections 36-39) — a tenant's own override of ONE
document type's prefix (`"SO"` -> `"SALE"`, say). Deliberately does NOT
duplicate `apps.purchasing.models.DocumentSequence` (the actual
transaction-safe counter, Phase 10) — this table holds ONLY the prefix
string; the counter itself, and its `(tenant, document_type, period_key)`
keying, are completely untouched. Changing a prefix can never corrupt or
collide with already-issued numbers (spec section 39) because the
counter is keyed by `document_type`, never by the prefix string itself —
a prefix change only affects the text prepended to NUMBERS ISSUED AFTER
the change; every previously-issued `SalesOrder.order_number` etc. stays
exactly as stored.

`document_type` matches the SAME free-string values `next_document_number`
callers already use (`"sales_order"`, `"purchase_order"`, `"expense"`,
`"sales_return"`, ...) — see `apps.purchasing.services.numbering.
next_document_number`'s own additive lookup (Development Rule 62
precedent: a later phase may add an optional capability to an earlier
phase's own function).
"""

from django.db import models

from apps.businesses.models import BusinessOwnedModel


class DocumentPrefix(BusinessOwnedModel):
    document_type = models.CharField(max_length=30)
    prefix = models.CharField(max_length=10)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business", "document_type"], name="unique_document_prefix_per_business_type"),
        ]

    def __str__(self):
        return f"{self.document_type} -> {self.prefix} ({self.business_id})"
