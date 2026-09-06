from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _seed_rbac(sender, **kwargs):
    # Deferred import: management commands aren't safe to import at
    # module load time (before the app registry is ready).
    from django.core.management import call_command

    call_command("seed_rbac", verbosity=0)


class RolesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.roles"
    verbose_name = "Roles & Permissions"

    def ready(self):
        # Auto-seeding on every migrate (Phase 04 spec section 45: "a
        # deterministic initialization method... the initialization must
        # be idempotent") means the catalog and 8 system roles always
        # exist right after `manage.py migrate` — in dev, in production,
        # and critically in the test runner's own migrate-then-test
        # cycle, so the test suite never depends on a separate manual
        # step. `seed_rbac` remains runnable by hand too (e.g. to pick up
        # a catalog change without a new migration).
        post_migrate.connect(_seed_rbac, sender=self)
