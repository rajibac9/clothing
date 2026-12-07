"""
NotificationTemplate — an OPTIONAL per-business override of the built-in
default title/message wording for one (notification_type, channel,
language) combination (spec sections 58-59).

Every `NotificationType` already has a built-in default template (see
`default_templates.py`) — a business only needs a row here if it wants
to customize wording (e.g. its own tone, or a language `default_templates.py`
doesn't ship). `services.render_notification` looks up an ACTIVE
override first, falling back to the built-in default, the same
"row optional, code supplies the default" pattern `AlertRule`/
`InventorySettings` already use.

SAFE VARIABLES ONLY (spec section 58: "never allow arbitrary executable
template code"): `title_template`/`message_template` are plain strings
containing only `{{variable_name}}` placeholders, substituted by
`services._render_string` via a fixed regex — never Python `.format()`,
never `eval`/`exec`, never Django's own template engine (which allows
much more than variable substitution). An unknown `{{variable}}` is left
untouched rather than raising, so a template written against a future
field never crashes an in-progress notification.
"""

from django.db import models

from apps.businesses.models import BusinessOwnedModel

from ..choices import DeliveryChannel, NotificationType


class NotificationTemplate(BusinessOwnedModel):
    notification_type = models.CharField(max_length=40, choices=NotificationType.choices)
    channel = models.CharField(max_length=10, choices=DeliveryChannel.choices)
    language = models.CharField(max_length=10, default="en")

    title_template = models.CharField(max_length=255)
    message_template = models.TextField()

    is_active = models.BooleanField(default=True)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["business", "notification_type", "channel", "language"],
                name="unique_template_per_business_type_channel_language",
            ),
        ]

    def __str__(self):
        return f"{self.notification_type}/{self.channel}/{self.language}"
