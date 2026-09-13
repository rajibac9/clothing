"""
SettingsChangeLog (spec sections 68-69) — persisted history for the
SENSITIVE scopes spec section 69 names explicitly (Tax, Currency,
Numbering, Inventory rules, Payment configuration), never every trivial
UI preference (`UserPreference` is never logged here — spec section 69's
own "do not make every trivial UI preference auditable"). A real,
queryable row per change (not just a structured-log line) because spec
section 69 asks to "maintain history", which a log line alone doesn't
give a frontend anything to list/filter.

Direct `TenantOwnedModel` (not Business-owned) — this needs to survive
and remain queryable even for the one scope that lives on `Tenant`
itself (a base-currency change), and every other scope reaches its own
tenant through `business.tenant` anyway, so a direct FK is no less
correct and matches the "high-volume ledger" precedent
(`PaymentTransaction`/`Notification`) rather than `SalesOrderLine`'s
detail-row one.
"""

from django.db import models

from apps.tenants.models import TenantOwnedModel


class SettingsChangeLog(TenantOwnedModel):
    scope = models.CharField(max_length=30, help_text="e.g. 'tax', 'currency', 'numbering', 'inventory', 'payment'.")
    field_name = models.CharField(max_length=100)
    old_value = models.TextField(blank=True)
    new_value = models.TextField(blank=True)
    changed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta(TenantOwnedModel.Meta):
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["tenant", "scope"]),
        ]

    def __str__(self):
        return f"{self.scope}.{self.field_name}: {self.old_value!r} -> {self.new_value!r}"
