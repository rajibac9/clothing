"""Idempotent system payment-method bootstrap — mirrors seed_units exactly."""

from django.core.management.base import BaseCommand

from apps.payments.models import PaymentMethod, PaymentMethodType

# code, name, method_type, requires_provider
SYSTEM_METHODS = [
    ("CASH", "Cash", PaymentMethodType.CASH, False),
    ("CARD", "Card", PaymentMethodType.CARD, True),
    ("BANK_TRANSFER", "Bank Transfer", PaymentMethodType.BANK_TRANSFER, False),
    ("DIGITAL_WALLET", "Digital Wallet", PaymentMethodType.DIGITAL_WALLET, True),
    ("OTHER", "Other", PaymentMethodType.OTHER, False),
]


class Command(BaseCommand):
    help = "Seed the system payment methods (CASH, CARD, ...). Idempotent — safe to run repeatedly."

    def handle(self, *args, **options):
        created = 0
        for code, name, method_type, requires_provider in SYSTEM_METHODS:
            _method, was_created = PaymentMethod.objects.update_or_create(
                tenant=None,
                code=code,
                defaults={"name": name, "method_type": method_type, "requires_provider": requires_provider, "is_system": True},
            )
            created += int(was_created)

        self.stdout.write(
            self.style.SUCCESS(
                f"Payment method seed complete: {created} method(s) created "
                f"({PaymentMethod.objects.filter(tenant=None).count()} system methods total)."
            )
        )
