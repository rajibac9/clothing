from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _seed_currencies(sender, **kwargs):
    from django.core.management import call_command

    call_command("seed_currencies", verbosity=0)


class SettingsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.settings"
    verbose_name = "Settings & Business Configuration"

    def ready(self):
        # Same pattern as apps.roles/apps.products/apps.payments/apps.returns
        # — idempotent, always in sync, and the test database gets it for free.
        post_migrate.connect(_seed_currencies, sender=self)
