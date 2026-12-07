"""
Read-only composition (spec sections 59, 65-67) — every function here
reads OTHER apps' own models directly, never a duplicated calculation.
"""

from .models import DocumentSettings, POSSettings, TaxSettings
from .resolvers import resolve_business


def get_business_settings_view(tenant):
    """Composes Tenant + BusinessProfile + this app's own `BusinessSettings`
    into ONE section response (spec section 59 — one logical section,
    never one giant response spanning every scope) — see `models/
    business.py`'s own docstring for why each field lives where it does."""
    from apps.businesses.models import BusinessProfile

    from .services import get_or_create_business_settings

    business = resolve_business(tenant)
    profile = BusinessProfile.objects.filter(tenant=tenant).first()
    own = get_or_create_business_settings(business) if business else None

    return {
        "name": tenant.name, "legal_name": tenant.legal_name, "email": tenant.email, "phone": tenant.phone,
        "logo": tenant.logo, "country": tenant.country, "currency": tenant.currency, "language": tenant.language,
        "timezone": tenant.timezone,
        "business_type": profile.business_type if profile else None,
        "registration_number": profile.registration_number if profile else "",
        "tax_number": profile.tax_number if profile else "",
        "website": profile.website if profile else "",
        "description": profile.description if profile else "",
        "address_line_1": profile.address_line_1 if profile else "",
        "address_line_2": profile.address_line_2 if profile else "",
        "city": profile.city if profile else "",
        "state_province": profile.state_province if profile else "",
        "postal_code": profile.postal_code if profile else "",
        "display_name": own.display_name if own else "",
        "support_email": own.support_email if own else "",
        "alternate_phone": own.alternate_phone if own else "",
        "facebook_url": own.facebook_url if own else "",
        "instagram_url": own.instagram_url if own else "",
        "twitter_url": own.twitter_url if own else "",
        "date_format": own.date_format if own else None,
        "time_format": own.time_format if own else None,
        "number_format": own.number_format if own else None,
        "multi_currency_enabled": own.multi_currency_enabled if own else False,
        "allowed_currencies": list(own.allowed_currencies.values_list("code", flat=True)) if own else [],
    }


def get_onboarding_status(tenant):
    """spec sections 65-67 — DERIVED, never a stored flag that could
    drift out of sync (Development Rule 61's precedent). Each item is a
    cheap `.exists()` check against a model an EARLIER phase already
    owns; this function computes nothing an earlier phase didn't already
    represent."""
    from apps.branches.models import Branch
    from apps.businesses.models import BusinessProfile
    from apps.payments.models import PaymentMethod
    from apps.warehouses.models import Warehouse

    business = resolve_business(tenant)
    profile = BusinessProfile.objects.filter(tenant=tenant).first()

    items = {
        "business_information": {
            "required": True,
            "complete": bool(profile and profile.registration_number and tenant.name),
        },
        "currency": {"required": True, "complete": bool(tenant.currency)},
        "tax": {
            "required": False,
            "complete": TaxSettings.objects.filter(business=business).exists() if business else False,
        },
        "branch": {"required": True, "complete": Branch.objects.filter(business=business).exists() if business else False},
        "warehouse": {"required": True, "complete": Warehouse.objects.filter(business=business).exists() if business else False},
        "payment_method": {
            "required": True,
            "complete": PaymentMethod.objects.filter(models_q_tenant_or_system(tenant), is_active=True).exists(),
        },
        "pos": {"required": False, "complete": POSSettings.objects.filter(business=business).exists() if business else False},
        "invoice_settings": {
            "required": False,
            "complete": DocumentSettings.objects.filter(business=business).exists() if business else False,
        },
    }
    required_complete = all(v["complete"] for v in items.values() if v["required"])
    return {"items": items, "setup_complete": required_complete}


def models_q_tenant_or_system(tenant):
    from django.db.models import Q

    return Q(tenant=tenant) | Q(tenant__isnull=True)
