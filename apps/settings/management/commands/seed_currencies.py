"""Idempotent currency catalog bootstrap (spec section 16) — mirrors
`apps.products.management.commands.seed_units`'s own "system rows,
safe to re-run" precedent exactly."""

from django.core.management.base import BaseCommand

from apps.settings.models import Currency

CURRENCIES = [
    ("NPR", "Nepalese Rupee", "Rs.", 2),
    ("USD", "US Dollar", "$", 2),
    ("EUR", "Euro", "€", 2),
    ("GBP", "British Pound", "£", 2),
    ("INR", "Indian Rupee", "₹", 2),
    ("AUD", "Australian Dollar", "A$", 2),
    ("CAD", "Canadian Dollar", "C$", 2),
    ("AED", "UAE Dirham", "د.إ", 2),
    ("SAR", "Saudi Riyal", "﷼", 2),
    ("QAR", "Qatari Riyal", "ر.ق", 2),
    ("JPY", "Japanese Yen", "¥", 0),
    ("CNY", "Chinese Yuan", "¥", 2),
    ("SGD", "Singapore Dollar", "S$", 2),
    ("MYR", "Malaysian Ringgit", "RM", 2),
    ("BDT", "Bangladeshi Taka", "৳", 2),
    ("PKR", "Pakistani Rupee", "₨", 2),
    ("LKR", "Sri Lankan Rupee", "Rs.", 2),
    ("ZAR", "South African Rand", "R", 2),
    ("CHF", "Swiss Franc", "Fr.", 2),
    ("NZD", "New Zealand Dollar", "NZ$", 2),
]


class Command(BaseCommand):
    help = "Seeds the system currency catalog. Idempotent — safe to run repeatedly."

    def handle(self, *args, **options):
        created = 0
        for code, name, symbol, decimal_places in CURRENCIES:
            _currency, was_created = Currency.objects.update_or_create(
                code=code, defaults={"name": name, "symbol": symbol, "decimal_places": decimal_places, "is_active": True}
            )
            created += int(was_created)
        self.stdout.write(self.style.SUCCESS(f"Currency seed complete: {created} currency(ies) created ({Currency.objects.count()} total)."))
