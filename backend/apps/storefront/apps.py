from django.apps import AppConfig


class StorefrontConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.storefront"
    verbose_name = "Public website"

    def ready(self):
        from . import signals  # noqa: F401 (connects the receivers that refresh the site)
