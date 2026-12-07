"""
AlertRule — a tenant's own override of one event type's severity/
priority/channels/audience/threshold/cooldown (spec sections 29-31, 82-84).

BUSINESS OWNERSHIP (Development Rule 53's continuation): a rule is
configured per business, like `LoyaltyProgram`/`Promotion` — extends
`BusinessOwnedModel` directly, not `TenantOwnedModel`.

ONE RULE PER (business, event_type) — a deliberate simplification
(documented, mirroring Loyalty's own "one active default program per
business" precedent from Phase 20): this phase does not support multiple
competing threshold TIERS for the same event type (e.g. two different
"large sale" bands). A tenant that outgrows this configures the single
threshold that matters to them; genuine multi-tier rules are future work.

RELATIONAL FIELDS OVER JSON (spec section 30 — "do not put everything
into JSON if relational fields are more suitable"): `severity`,
`priority`, `threshold_value`, `comparison`, `recipient_permission_code`,
and `cooldown_minutes` are all real columns. Only `channels` (a short,
fixed-shape list of enum values with no internal structure worth
columns) is JSON.

NO ARBITRARY CONDITIONS (spec section 83): there is no field anywhere on
this model that accepts a Python/SQL expression. `comparison` is a
`RuleComparison` choice; `rules.evaluate_condition()` is the only code
that ever interprets it, against a single pre-computed numeric value the
caller supplies — never a user-supplied field name or operator string
reaching the database directly.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models

from apps.businesses.models import BusinessOwnedModel

from ..choices import DeliveryChannel, NotificationPriority, NotificationSeverity, NotificationType, RuleComparison
from ..constants import IMPLEMENTED_CHANNELS


class AlertRule(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=150)
    event_type = models.CharField(max_length=40, choices=NotificationType.choices, db_index=True)
    is_active = models.BooleanField(default=True)

    severity = models.CharField(max_length=10, choices=NotificationSeverity.choices, default=NotificationSeverity.WARNING)
    priority = models.CharField(max_length=10, choices=NotificationPriority.choices, default=NotificationPriority.NORMAL)

    threshold_value = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True,
        help_text="Only meaningful for threshold-driven event types (LARGE_SALE, LARGE_DISCOUNT, ...). "
        "Blank for condition-driven types like LOW_STOCK, which already have their own configuration "
        "(InventoryBalance.reorder_level) — spec section 10.",
    )
    comparison = models.CharField(max_length=4, choices=RuleComparison.choices, default=RuleComparison.GTE)

    recipient_permission_code = models.CharField(
        max_length=150,
        help_text="A real apps.roles.models.Permission.code — the audience is 'everyone in this "
        "business currently holding this permission', never a hard-coded role name.",
    )
    channels = models.JSONField(default=list, help_text="List of DeliveryChannel values.")
    cooldown_minutes = models.PositiveIntegerField(default=0)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta(BusinessOwnedModel.Meta):
        ordering = ["event_type"]
        constraints = [
            models.UniqueConstraint(fields=["business", "event_type"], name="unique_alert_rule_per_event_per_business"),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.event_type})"

    def clean(self):
        super().clean()
        from apps.roles.models import Permission

        if self.recipient_permission_code and not Permission.objects.filter(code=self.recipient_permission_code).exists():
            raise ValidationError({"recipient_permission_code": "Unknown permission code."})

        channels = self.channels or []
        if not isinstance(channels, list) or not channels:
            raise ValidationError({"channels": "At least one channel is required."})
        valid_values = set(DeliveryChannel.values)
        unknown = [c for c in channels if c not in valid_values]
        if unknown:
            raise ValidationError({"channels": f"Unknown channel(s): {unknown}."})
        unimplemented = [c for c in channels if c not in IMPLEMENTED_CHANNELS]
        if unimplemented:
            raise ValidationError(
                {"channels": f"{unimplemented} — no provider is configured for this channel yet (spec sections 45-46)."}
            )
