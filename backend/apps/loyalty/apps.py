from django.apps import AppConfig


class LoyaltyConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.loyalty"
    verbose_name = "Loyalty & Customer Rewards"

    def ready(self):
        from . import signals  # noqa: F401 — connects the post_save receivers, see that module's own docstring
