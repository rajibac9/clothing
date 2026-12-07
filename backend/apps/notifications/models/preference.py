"""
Per-user notification configuration (spec sections 32-33, 56, 59-60).

Two separate models, not one wide row — they answer genuinely different
questions and grow independently:

- `NotificationTypePreference`: "for THIS notification type, which
  channels do I want?" — one row per (tenant, user, notification_type)
  the user has ever customized. A type with NO row uses the channels its
  effective `AlertRule` (or `DEFAULT_ALERT_RULES`) already names — so
  the common case ("I never touched my settings") needs zero rows,
  mirroring `InventorySettings`/`AlertRule`'s own "row is an override,
  not a requirement" pattern.
- `NotificationSettings`: one row per (tenant, user) holding the handful
  of genuinely per-person, per-type-independent preferences — quiet
  hours, digest opt-in, language. Lazily created on first read
  (`services.get_or_create_settings`), never via a signal.

CRITICAL TYPES (spec section 33): `constants.CRITICAL_TYPES` can never
be suppressed on the IN_APP channel via `NotificationTypePreference` —
enforced in `services.get_effective_channels`, not by refusing to save a
preference row (a user may still turn EMAIL off for a critical type;
only the in-app copy is mandatory).
"""

from django.db import models

from apps.tenants.models import TenantOwnedModel

from ..choices import NotificationType


class NotificationTypePreference(TenantOwnedModel):
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="notification_type_preferences")
    notification_type = models.CharField(max_length=40, choices=NotificationType.choices)

    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    push_enabled = models.BooleanField(default=True)

    class Meta(TenantOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["tenant", "user", "notification_type"], name="unique_type_preference_per_user"
            ),
        ]

    def __str__(self):
        return f"{self.user_id} / {self.notification_type}"


class NotificationSettings(TenantOwnedModel):
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="notification_settings")

    language = models.CharField(max_length=10, default="en", help_text="spec sections 59-60 — localization foundation.")

    quiet_hours_enabled = models.BooleanField(default=False)
    quiet_hours_start = models.TimeField(null=True, blank=True)
    quiet_hours_end = models.TimeField(null=True, blank=True)

    daily_digest_enabled = models.BooleanField(default=False)
    weekly_digest_enabled = models.BooleanField(default=False)

    class Meta(TenantOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["tenant", "user"], name="unique_notification_settings_per_user"),
        ]

    def __str__(self):
        return f"Notification settings for {self.user_id}"

    def in_quiet_hours(self, at_time):
        """`at_time` is a naive `datetime.time` already converted to the
        relevant local time (see `channels.email.EmailChannel` — always
        the TENANT's own timezone, never the server's, same as Phase 21's
        `apps.reports.dates`). Handles a window that wraps past midnight
        (e.g. 22:00 -> 07:00)."""
        if not self.quiet_hours_enabled or self.quiet_hours_start is None or self.quiet_hours_end is None:
            return False
        start, end = self.quiet_hours_start, self.quiet_hours_end
        if start <= end:
            return start <= at_time < end
        return at_time >= start or at_time < end
