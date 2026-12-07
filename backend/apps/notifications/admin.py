from django.contrib import admin

from .models import AlertRule, Notification, NotificationDelivery, NotificationSettings, NotificationTemplate, NotificationTypePreference


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["public_id", "tenant", "recipient", "notification_type", "severity", "status", "is_read", "created_at"]
    list_filter = ["notification_type", "severity", "status", "is_read"]
    search_fields = ["title", "message", "recipient__email"]
    readonly_fields = [f.name for f in Notification._meta.fields]

    def has_add_permission(self, request):
        return False  # every row is server-created (see services.py)


@admin.register(AlertRule)
class AlertRuleAdmin(admin.ModelAdmin):
    list_display = ["name", "business", "event_type", "is_active", "severity", "priority", "cooldown_minutes"]
    list_filter = ["event_type", "is_active", "severity"]


@admin.register(NotificationTemplate)
class NotificationTemplateAdmin(admin.ModelAdmin):
    list_display = ["business", "notification_type", "channel", "language", "is_active"]
    list_filter = ["channel", "language", "is_active"]


admin.site.register(NotificationDelivery)
admin.site.register(NotificationSettings)
admin.site.register(NotificationTypePreference)
