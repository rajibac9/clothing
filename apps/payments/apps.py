from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _seed_payment_methods(sender, **kwargs):
    from django.core.management import call_command

    call_command("seed_payment_methods", verbosity=0)


class PaymentsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.payments"
    verbose_name = "Payments"

    def ready(self):
        # Same auto-seed-on-migrate pattern as apps.roles/apps.products —
        # see those modules for the full reasoning.
        post_migrate.connect(_seed_payment_methods, sender=self)
