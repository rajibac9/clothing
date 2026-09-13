"""
BusinessSettings — the handful of business-identity/contact/localization/
multi-currency fields that genuinely don't exist anywhere yet, ONE row
per business (Development Rule 53 precedent). Deliberately NOT a
grab-bag: everything ELSE spec section 9 asks for already exists —

    Tenant (Phase 02):          name, legal_name, email, phone, logo,
                                 country, currency, language, timezone
    BusinessProfile (Phase 05): business_type, registration_number,
                                 tax_number, website, description,
                                 address_line_1/2, city, state_province,
                                 postal_code

`services.get_business_settings_view`/`update_business_settings` compose
ALL THREE models into one read/write facade at `/api/v1/settings/
business/` (spec section 59: one logical SECTION, not one row per
model) — this model exists only to hold what those two don't already.
"""

from django.db import models

from apps.businesses.models import BusinessOwnedModel

from ..choices import DateFormat, NumberFormat, TimeFormat


class BusinessSettings(BusinessOwnedModel):
    display_name = models.CharField(max_length=255, blank=True, help_text="Shown in the UI/documents if different from the tenant's own legal/trading name.")
    support_email = models.EmailField(blank=True)
    alternate_phone = models.CharField(max_length=32, blank=True)
    facebook_url = models.URLField(blank=True)
    instagram_url = models.URLField(blank=True)
    twitter_url = models.URLField(blank=True)

    date_format = models.CharField(max_length=10, choices=DateFormat.choices, default=DateFormat.YMD)
    time_format = models.CharField(max_length=3, choices=TimeFormat.choices, default=TimeFormat.H24)
    number_format = models.CharField(max_length=10, choices=NumberFormat.choices, default=NumberFormat.COMMA_THOUSANDS)

    multi_currency_enabled = models.BooleanField(default=False, help_text="spec section 18 — prepared only; no exchange-rate engine exists in this project.")
    allowed_currencies = models.ManyToManyField("settings.Currency", blank=True, related_name="allowed_for_businesses")

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], name="unique_business_settings_per_business"),
        ]

    def __str__(self):
        return f"Business settings for {self.business_id}"
