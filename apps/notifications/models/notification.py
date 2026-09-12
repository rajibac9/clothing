"""
Notification — the single row type backing both "notifications" and
"alerts" (spec section 5: "Both may use the same infrastructure").

TENANT OWNERSHIP: inherits `apps.tenants.models.TenantOwnedModel`
directly rather than deriving it through `recipient` (a User) or through
whatever entity triggered it — the same high-volume, directly-queried
ledger reasoning `PaymentTransaction`/`StockMovement` already established
(Phase 08/14 precedent): this table is read constantly (every page load's
notification bell) and filtered by tenant on every single query, so a
direct indexed column beats a join.

ALERT vs NOTIFICATION: never a stored boolean — see
`constants.ALERT_TYPES` and Development Rule 60's precedent (Promotion's
own `status`-only design). `NotificationQuerySet.alerts()`/`.plain()`
below are how a caller asks either question without duplicating the
membership test everywhere.

DEDUPLICATION (spec sections 11-13, 49):
- `dedup_key` + the partial `unique_active_alert_per_recipient` index is
  how a CONDITION-based alert (low stock, out of stock, ...) is prevented
  from being recreated while one is already ACTIVE for the same
  (tenant, recipient, dedup_key) — see `services.create_or_refresh_alert`.
  Automatic resolution (the condition clearing) closes every recipient's
  copy sharing that `dedup_key` at once; a recipient's own manual
  acknowledge/dismiss/resolve only ever changes THEIR OWN row — this
  project's chosen, documented meaning of "my notification inbox is
  mine" (see this app's own `NOTIFICATION_ARCHITECTURE.md`).
- `source_event_id` + the partial `unique_notification_per_event`
  index is the general EVENT-idempotency mechanism (spec section 49):
  the same business event (e.g. "sale #10045 confirmed") delivered
  twice to the same recipient never creates a second row.

`entity_id` stores the target's `public_id` (a UUID, as text) — never
the internal auto-increment primary key, the same "never expose the
internal pk externally" convention every model in this project already
follows for its own `public_id` field.
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel

from ..choices import NotificationPriority, NotificationSeverity, NotificationStatus
from ..constants import ALERT_TYPES


class NotificationQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        return self.filter(tenant=tenant)

    def for_recipient(self, user):
        return self.filter(recipient=user)

    def unread(self):
        return self.filter(is_read=False)

    def active(self):
        return self.filter(status=NotificationStatus.ACTIVE)

    def alerts(self):
        return self.filter(notification_type__in=ALERT_TYPES)

    def plain(self):
        return self.exclude(notification_type__in=ALERT_TYPES)


class NotificationManager(models.Manager):
    def get_queryset(self):
        return NotificationQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class Notification(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    recipient = models.ForeignKey(
        "accounts.User", on_delete=models.CASCADE, related_name="notifications",
        help_text="Always a specific staff User within `tenant` — never a broadcast row.",
    )

    notification_type = models.CharField(max_length=40, db_index=True)  # NotificationType — CharField, not
    # a hard FK-like TextChoices field with `choices=`, so a value seeded by a later phase's own migration
    # never requires this model to change (mirrors LoyaltyPointTransaction.reference_type's own reasoning).

    title = models.CharField(max_length=255)
    message = models.TextField()

    severity = models.CharField(max_length=10, choices=NotificationSeverity.choices, default=NotificationSeverity.INFO)
    priority = models.CharField(max_length=10, choices=NotificationPriority.choices, default=NotificationPriority.NORMAL)
    status = models.CharField(max_length=15, choices=NotificationStatus.choices, default=NotificationStatus.ACTIVE, db_index=True)

    # spec sections 69-70: entity reference for the frontend to route to —
    # never a raw URL supplied by anything (there IS no client input into
    # this model at all; every row is server-created).
    entity_type = models.CharField(max_length=50, blank=True)
    entity_id = models.CharField(max_length=64, blank=True, help_text="The target's public_id, never its internal pk.")
    action_type = models.CharField(max_length=50, blank=True, help_text="A frontend routing hint, e.g. 'VIEW_PRODUCT'.")

    metadata = models.JSONField(default=dict, blank=True, help_text="Extra structured context for the frontend/template rendering.")

    dedup_key = models.CharField(max_length=220, blank=True, db_index=True)
    source_event_id = models.CharField(max_length=220, blank=True, db_index=True)

    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)

    acknowledged_at = models.DateTimeField(null=True, blank=True)
    acknowledged_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    dismissed_at = models.DateTimeField(null=True, blank=True)
    dismissed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    expires_at = models.DateTimeField(null=True, blank=True, help_text="Retention policy cutoff — see tasks.cleanup_expired_notifications.")

    objects = NotificationManager()

    class Meta(TenantOwnedModel.Meta):
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["tenant", "recipient", "dedup_key"],
                condition=models.Q(status="active") & ~models.Q(dedup_key=""),
                name="unique_active_alert_per_recipient",
            ),
            models.UniqueConstraint(
                fields=["tenant", "recipient", "notification_type", "source_event_id"],
                condition=~models.Q(source_event_id=""),
                name="unique_notification_per_event",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "recipient", "is_read"]),
            models.Index(fields=["tenant", "recipient", "created_at"]),
            models.Index(fields=["notification_type"]),
            models.Index(fields=["entity_type", "entity_id"]),
            models.Index(fields=["status"]),
            models.Index(fields=["expires_at"]),
        ]

    def __str__(self):
        return f"[{self.severity}] {self.title} -> {self.recipient_id}"

    @property
    def is_alert(self):
        return self.notification_type in ALERT_TYPES
