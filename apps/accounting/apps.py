from django.apps import AppConfig


class AccountingConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.accounting"
    verbose_name = "Accounting & Finance"

    def ready(self):
        from . import signals  # noqa: F401 — connects post_save receivers, see that module's own docstring
