from django.apps import AppConfig


class NotificationsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.notifications"
    verbose_name = "Notifications & Alerts"

    def ready(self):
        from . import signals  # noqa: F401 — connects the post_save receivers, see that module's own docstring
