"""
UserPreference (spec sections 49-50) — a PERSONAL UI preference,
deliberately separate from every business-configuration model above: a
user's own theme/table-density choice must never affect the business
(spec section 49's own explicit warning), so this is `TenantOwnedModel`
+ a `user` FK (one row per (tenant, user), like `apps.notifications.
models.NotificationSettings` from Phase 22), never a `BusinessOwnedModel`
— a preference belongs to a PERSON acting within a tenant, not to the
business itself.

`language`/`timezone` here are a PERSONAL OVERRIDE of `Tenant.language`/
`Tenant.timezone` — blank means "inherit the tenant's own value" (see
`services.resolve_user_locale`). `dashboard_layout` is a free JSON blob
(spec section 49's own "Dashboard Layout") — deliberately unstructured
since this is a pure UI-layer concern this backend never reads for any
business decision.
"""

from django.db import models

from common.validators import LANGUAGE_CODE_VALIDATOR, validate_timezone

from apps.tenants.models import TenantOwnedModel

from ..choices import TableDensity, Theme


class UserPreference(TenantOwnedModel):
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="settings_preferences")
    theme = models.CharField(max_length=10, choices=Theme.choices, default=Theme.SYSTEM)
    language = models.CharField(max_length=10, blank=True, validators=[LANGUAGE_CODE_VALIDATOR], help_text="Blank = inherit the tenant's own language.")
    timezone = models.CharField(max_length=64, blank=True, validators=[validate_timezone], help_text="Blank = inherit the tenant's own timezone.")
    table_density = models.CharField(max_length=15, choices=TableDensity.choices, default=TableDensity.COMFORTABLE)
    dashboard_layout = models.JSONField(default=dict, blank=True)

    class Meta(TenantOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["tenant", "user"], name="unique_user_preference_per_user"),
        ]

    def __str__(self):
        return f"Preferences for {self.user_id} @ {self.tenant_id}"
