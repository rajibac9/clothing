"""
NotificationDelivery — one row per (notification, external channel)
attempt (spec sections 42, 78-79). Only created for channels that
involve an actual external send — EMAIL today; never for IN_APP, whose
"delivery" is simply the `Notification` row existing (spec section 42).

Plain `models.Model`, not `TenantOwnedModel` — like `SalesOrderLine`
(Phase 12) and `PromotionUsage`'s line-level detail, tenant is reached
through the parent (`notification.tenant`); a second, independently
settable tenant column here could only ever agree with the parent's or
be a bug.
"""

from django.db import models

from ..choices import DeliveryChannel, DeliveryStatus


class NotificationDelivery(models.Model):
    notification = models.ForeignKey("notifications.Notification", on_delete=models.CASCADE, related_name="deliveries")
    channel = models.CharField(max_length=10, choices=DeliveryChannel.choices)
    status = models.CharField(max_length=10, choices=DeliveryStatus.choices, default=DeliveryStatus.PENDING, db_index=True)

    attempts = models.PositiveSmallIntegerField(default=0)
    last_error = models.CharField(max_length=500, blank=True)

    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["notification", "channel"]),
        ]

    def __str__(self):
        return f"{self.channel} delivery for notification {self.notification_id} ({self.status})"
