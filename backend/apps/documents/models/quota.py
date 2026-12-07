"""
StorageUsage — one row per business, tracking cumulative bytes stored
(spec sections 64-65). A running counter maintained under `select_for_
update()` by `services.upload_file`/`delete_file` (never recomputed by
summing every `File` row on each check — that would not scale, spec
section 75) — `services.reconcile_storage_usage` is the read-only
diagnostic that recomputes it from scratch for comparison, the same
"stored projection + a reconciliation function" pattern
`apps.loyalty.models.LoyaltyAccount.points_balance` already established
in Phase 20.

BUSINESS-OWNED, not tenant-direct: storage is naturally a per-business
resource/plan concept (like a subscription limit), mirroring
`LoyaltyProgram`/`AlertRule`'s own `BusinessOwnedModel` precedent rather
than `TenantOwnedModel`.
"""

from django.conf import settings
from django.db import models

from apps.businesses.models import BusinessOwnedModel


class StorageUsage(BusinessOwnedModel):
    bytes_used = models.PositiveBigIntegerField(default=0)
    quota_bytes = models.PositiveBigIntegerField(
        default=settings.DEFAULT_TENANT_STORAGE_QUOTA_MB * 1024 * 1024,
        help_text="Configurable per business — no per-tenant override UI yet (see DOCUMENT_RETENTION.md).",
    )

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], name="unique_storage_usage_per_business"),
        ]

    def __str__(self):
        return f"Storage for {self.business_id}: {self.bytes_used}/{self.quota_bytes} bytes"

    @property
    def percent_used(self):
        if self.quota_bytes == 0:
            return None
        return round((self.bytes_used / self.quota_bytes) * 100, 2)

    def has_room_for(self, additional_bytes):
        return (self.bytes_used + additional_bytes) <= self.quota_bytes
