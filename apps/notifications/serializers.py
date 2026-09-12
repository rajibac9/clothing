"""
`NotificationSerializer` is read-only — nothing in this app accepts a
client-authored `Notification` (every row is server-created; see
`services.py`'s own module docstring). Its nested `entity`/`action`
match spec section 86's example response exactly.

`AlertRule` follows this project's established read/write-serializer
split (see `apps.loyalty.serializers.program`): a read-only
`ModelSerializer` for GET/list, and plain `Serializer` subclasses for
CREATE/UPDATE whose `validated_data` the view passes to a `services.py`
function — never `serializer.save()` directly, so every write still
goes through one auditable, validated entry point.
"""

from rest_framework import serializers

from .choices import DeliveryChannel, NotificationPriority, NotificationSeverity, NotificationType, RuleComparison
from .models import AlertRule, Notification, NotificationSettings, NotificationTypePreference


class NotificationSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    type = serializers.CharField(source="notification_type", read_only=True)
    entity = serializers.SerializerMethodField()
    action = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            "id", "type", "title", "message", "severity", "priority", "status",
            "is_read", "read_at", "created_at", "expires_at", "entity", "action", "metadata",
        ]
        read_only_fields = fields

    def get_entity(self, obj):
        if not obj.entity_type:
            return None
        return {"type": obj.entity_type, "id": obj.entity_id}

    def get_action(self, obj):
        if not obj.action_type:
            return None
        return {"type": obj.action_type}


class NotificationTypePreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationTypePreference
        fields = ["notification_type", "in_app_enabled", "email_enabled", "push_enabled"]


class NotificationSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationSettings
        fields = [
            "language", "quiet_hours_enabled", "quiet_hours_start", "quiet_hours_end",
            "daily_digest_enabled", "weekly_digest_enabled",
        ]


class AlertRuleSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = AlertRule
        fields = [
            "id", "name", "event_type", "is_active", "severity", "priority",
            "threshold_value", "comparison", "recipient_permission_code", "channels", "cooldown_minutes",
            "created_at", "updated_at",
        ]
        read_only_fields = fields


class AlertRuleWriteSerializer(serializers.Serializer):
    """Shared shape for both create and update — `services.py`'s
    `create_alert_rule`/`update_alert_rule` accept the same keyword
    names, and `AlertRule.clean()` (not this serializer) is the one
    place `recipient_permission_code`/`channels` are actually validated
    against the real Permission/DeliveryChannel catalogs (spec section
    83 — never duplicate that check in two places)."""

    name = serializers.CharField(max_length=150)
    event_type = serializers.ChoiceField(choices=NotificationType.choices)
    is_active = serializers.BooleanField(required=False, default=True)
    severity = serializers.ChoiceField(choices=NotificationSeverity.choices, required=False, default=NotificationSeverity.WARNING)
    priority = serializers.ChoiceField(choices=NotificationPriority.choices, required=False, default=NotificationPriority.NORMAL)
    threshold_value = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, default=None)
    comparison = serializers.ChoiceField(choices=RuleComparison.choices, required=False, default=RuleComparison.GTE)
    recipient_permission_code = serializers.CharField(max_length=150)
    channels = serializers.ListField(child=serializers.ChoiceField(choices=DeliveryChannel.choices), allow_empty=False)
    cooldown_minutes = serializers.IntegerField(required=False, default=0, min_value=0)


class AlertRuleUpdateSerializer(AlertRuleWriteSerializer):
    name = serializers.CharField(max_length=150, required=False)
    event_type = serializers.ChoiceField(choices=NotificationType.choices, required=False)
    recipient_permission_code = serializers.CharField(max_length=150, required=False)
    channels = serializers.ListField(child=serializers.ChoiceField(choices=DeliveryChannel.choices), allow_empty=False, required=False)
