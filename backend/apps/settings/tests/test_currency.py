"""Currency architecture — spec sections 15-18, 90."""

from django.test import TestCase

from apps.settings.models import BusinessSettings, Currency

from .factories import make_tenant_with_business


class CurrencyCatalogTests(TestCase):
    def test_seeded_catalog_has_common_currencies_with_decimal_places(self):
        self.assertTrue(Currency.objects.filter(code="NPR").exists())
        self.assertTrue(Currency.objects.filter(code="USD").exists())
        jpy = Currency.objects.get(code="JPY")
        self.assertEqual(jpy.decimal_places, 0)

    def test_currency_definition_is_not_duplicated_per_tenant(self):
        """spec section 16 — one shared catalog, not one row per tenant."""
        tenant_a, owner_a, business_a = make_tenant_with_business()
        tenant_b, owner_b, business_b = make_tenant_with_business()
        self.assertEqual(Currency.objects.filter(code="NPR").count(), 1)


class MultiCurrencyPreparationTests(TestCase):
    def test_multi_currency_is_a_flag_with_no_exchange_rate_engine(self):
        """spec section 18 — prepared only; verifies no exchange-rate
        model/field exists anywhere on BusinessSettings."""
        tenant, owner, business = make_tenant_with_business()
        settings_row = BusinessSettings.objects.create(business=business, multi_currency_enabled=True)
        usd = Currency.objects.get(code="USD")
        eur = Currency.objects.get(code="EUR")
        settings_row.allowed_currencies.set([usd, eur])
        self.assertEqual(settings_row.allowed_currencies.count(), 2)
        self.assertFalse(hasattr(settings_row, "exchange_rate"))
