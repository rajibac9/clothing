"""
Currency — a system-wide reference catalog (spec section 16: "separate
currency definition from tenant base currency; do not duplicate currency
metadata for every tenant"). Mirrors `apps.products.models.Unit`/
`apps.payments.models.PaymentMethod`'s own "system rows, seeded once,
read-only via the API" precedent exactly — no `tenant` FK at all here
(unlike `PaymentMethod`, no tenant ever needs its OWN custom currency).

`Tenant.currency` (Phase 02) stays the single source of truth for a
tenant's OWN base currency — a plain, already-validated 3-letter
`CharField` (`CURRENCY_CODE_VALIDATOR`). This model does not replace it;
`services.update_business_settings` validates a new `Tenant.currency`
value against `Currency.objects.filter(code=..., is_active=True)`
before saving, so "the currency must exist" (spec section 60) is
enforced without adding a second currency FIELD to Tenant.
"""

from django.db import models


class Currency(models.Model):
    code = models.CharField(max_length=3, unique=True, help_text="ISO 4217, e.g. 'NPR'.")
    name = models.CharField(max_length=100)
    symbol = models.CharField(max_length=8, blank=True)
    decimal_places = models.PositiveSmallIntegerField(default=2, help_text="spec section 17 — display precision only; every financial calculation in this project already uses Decimal regardless of this value.")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return self.code
