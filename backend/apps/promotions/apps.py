from django.apps import AppConfig


class PromotionsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.promotions"
    verbose_name = "Promotions & Discounts"

    def ready(self):
        from . import signals  # noqa: F401 — connects the post_save receiver, see that module's own docstring
