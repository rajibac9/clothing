from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _seed_units(sender, **kwargs):
    from django.core.management import call_command

    call_command("seed_units", verbosity=0)


class ProductsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.products"
    verbose_name = "Product Catalog"

    def ready(self):
        # Same pattern as apps.roles.apps — see that module's comment for
        # why auto-seeding on every migrate (rather than a one-off data
        # migration) is the right call here: idempotent, always in sync,
        # and the test database gets it for free.
        post_migrate.connect(_seed_units, sender=self)
