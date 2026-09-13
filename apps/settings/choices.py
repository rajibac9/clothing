"""Controlled vocabularies (spec sections 20, 26, 47, 54-55)."""

from django.db import models


class TaxDisplayMode(models.TextChoices):
    BEFORE_PRICE = "before_price", "Shown Before Price"
    INCLUDED = "included", "Included In Price"
    SEPARATE_ON_INVOICE = "separate_on_invoice", "Shown Separately On Invoice"


class DateFormat(models.TextChoices):
    YMD = "YYYY-MM-DD", "YYYY-MM-DD"
    DMY = "DD/MM/YYYY", "DD/MM/YYYY"
    MDY = "MM/DD/YYYY", "MM/DD/YYYY"


class TimeFormat(models.TextChoices):
    H24 = "24h", "24-hour"
    H12 = "12h", "12-hour (AM/PM)"


class NumberFormat(models.TextChoices):
    """spec section 47 — how thousands/decimal separators render.
    Display-only (never affects any stored Decimal value or calculation
    anywhere in this project — every amount is still stored and computed
    exactly as every prior phase already does)."""

    COMMA_THOUSANDS = "1,234.56", "1,234.56"
    PERIOD_THOUSANDS = "1.234,56", "1.234,56"
    SPACE_THOUSANDS = "1 234.56", "1 234.56"


class Theme(models.TextChoices):
    LIGHT = "light", "Light"
    DARK = "dark", "Dark"
    SYSTEM = "system", "System"


class TableDensity(models.TextChoices):
    COMFORTABLE = "comfortable", "Comfortable"
    COMPACT = "compact", "Compact"


class InventorySyncMode(models.TextChoices):
    REAL_TIME = "real_time", "Real-Time"
    PERIODIC = "periodic", "Periodic"
    MANUAL = "manual", "Manual"


class PriceSyncMode(models.TextChoices):
    ERP_PRICE = "erp_price", "Use ERP Price"
    WEBSITE_SPECIFIC = "website_specific", "Website-Specific Price"
    PRICE_LIST = "price_list", "Price List"
