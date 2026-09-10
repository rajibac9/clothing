"""
AccountingAccountMapping (Phase 17 spec section 19) — "Dr Sales
Revenue" must never mean a hard-coded account code like `4000`
anywhere in this app's own posting services; every automatic posting
service (`services/posting.py`) looks up its accounts through this
table instead.

`TenantOwnedModel`, not `BusinessOwnedModel` — a tenant has exactly one
`BusinessProfile` in this project today, so "one mapping per
(tenant, mapping_type)" and "one mapping per (business, mapping_type)"
are equivalent; `TenantOwnedModel` is the simpler of the two, and
`update_account_mapping()` still validates `account.business.tenant_id
== tenant.id` explicitly server-side either way.
"""

from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import AccountMappingType


class AccountingAccountMapping(TenantOwnedModel):
    mapping_type = models.CharField(max_length=25, choices=AccountMappingType.choices)
    account = models.ForeignKey("accounting.Account", on_delete=models.PROTECT, related_name="mappings")
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["mapping_type"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "mapping_type"], name="unique_mapping_type_per_tenant"),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return f"{self.mapping_type} -> {self.account}"
