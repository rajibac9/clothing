"""Idempotent system-return-reason bootstrap — mirrors
apps.payments.management.commands.seed_payment_methods exactly; wired
to auto-run via post_migrate in apps/returns/apps.py."""

from django.core.management.base import BaseCommand

from apps.returns.models import ReturnReason

# code, name, description
SYSTEM_REASONS = [
    ("DAMAGED", "Damaged Item", "The item arrived damaged or was damaged in use."),
    ("WRONG_ITEM", "Wrong Item Shipped", "The customer received a different item than ordered."),
    ("DEFECTIVE", "Defective / Not Working", "The item does not function as expected."),
    ("SIZE_FIT", "Size / Fit Issue", "The item does not fit or match the expected size."),
    ("NO_LONGER_NEEDED", "No Longer Needed", "The customer changed their mind or no longer needs the item."),
    ("OTHER", "Other", "A reason not covered by the options above."),
]


class Command(BaseCommand):
    help = "Seed the system return reasons. Idempotent — safe to run repeatedly."

    def handle(self, *args, **options):
        created = 0
        for code, name, description in SYSTEM_REASONS:
            _reason, was_created = ReturnReason.objects.update_or_create(
                tenant=None, code=code, defaults={"name": name, "description": description, "is_system": True}
            )
            created += int(was_created)

        self.stdout.write(
            self.style.SUCCESS(
                f"Return reason seed complete: {created} reason(s) created "
                f"({ReturnReason.objects.filter(tenant=None).count()} system reasons total)."
            )
        )
