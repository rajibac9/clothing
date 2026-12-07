from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _seed_return_reasons(sender, **kwargs):
    from django.core.management import call_command

    call_command("seed_return_reasons", verbosity=0)


class ReturnsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.returns"
    verbose_name = "Returns & Refunds"

    def ready(self):
        post_migrate.connect(_seed_return_reasons, sender=self)
