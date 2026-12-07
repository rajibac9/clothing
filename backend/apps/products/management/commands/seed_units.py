"""
Idempotent system-unit bootstrap — mirrors apps.roles.management.commands.seed_rbac
exactly (same reasoning: a management command, not a data migration, so
the catalog can grow later; wired to auto-run via post_migrate in
apps/products/apps.py).
"""

from django.core.management.base import BaseCommand

from apps.products.models import Unit

# code, name, symbol, decimal_precision
SYSTEM_UNITS = [
    ("PCS", "Piece", "pcs", 0),
    ("KG", "Kilogram", "kg", 3),
    ("G", "Gram", "g", 0),
    ("L", "Liter", "L", 3),
    ("ML", "Milliliter", "ml", 0),
    ("M", "Meter", "m", 2),
    ("BOX", "Box", "box", 0),
    ("PACK", "Pack", "pack", 0),
    ("PAIR", "Pair", "pair", 0),
    ("SET", "Set", "set", 0),
    ("DOZEN", "Dozen", "dz", 0),
]


class Command(BaseCommand):
    help = "Seed the system units (PCS, KG, L, ...). Idempotent — safe to run repeatedly."

    def handle(self, *args, **options):
        created = 0
        for code, name, symbol, precision in SYSTEM_UNITS:
            _unit, was_created = Unit.objects.update_or_create(
                tenant=None,
                code=code,
                defaults={"name": name, "symbol": symbol, "decimal_precision": precision, "is_system": True},
            )
            created += int(was_created)

        self.stdout.write(
            self.style.SUCCESS(
                f"Unit seed complete: {created} unit(s) created "
                f"({Unit.objects.filter(tenant=None).count()} system units total)."
            )
        )
