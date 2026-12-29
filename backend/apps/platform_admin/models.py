"""
What the platform's own staff did, shop by shop. A shop's owner can ask who was
in the shop and when, so visits are written down by the server, never by the
browser, and nothing here is ever changed or deleted by the app.
"""

from django.db import models


class PlatformEvent(models.Model):
    class Kind(models.TextChoices):
        OPENED = "opened", "Opened the shop"
        CREATED = "created", "Added the shop"
        ACTIVATED = "activated", "Made the shop active"
        PAUSED = "paused", "Paused the shop"
        OWNER = "owner", "Added an owner"
        INVITED = "invited", "Sent the owner a new link"
        COURIER = "courier", "Changed a courier"

    tenant = models.ForeignKey("tenants.Tenant", on_delete=models.CASCADE, related_name="platform_events")
    actor = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    note = models.CharField(max_length=300, blank=True)
    at = models.DateTimeField()

    class Meta:
        ordering = ["-at", "-pk"]
        indexes = [models.Index(fields=["tenant", "-at"]), models.Index(fields=["-at"])]

    def __str__(self):
        return f"{self.get_kind_display()}: {self.tenant_id}"
