from django.db import models


class CustomerType(models.TextChoices):
    """One generic Customer model for both — never separate,
    unrelated tables (Phase 11 spec section 5)."""

    INDIVIDUAL = "individual", "Individual"
    BUSINESS = "business", "Business"


class CustomerStatus(models.TextChoices):
    """
    A 4-state lifecycle, the same shape Supplier's own `status` uses
    (Phase 09) rather than a second, parallel `is_active` boolean
    (Development Rule 24, extended here from Product to Customer: one
    lifecycle field, never two that could disagree).

    UNLIKE every prior phase's lifecycle field, ARCHIVED is NOT terminal
    here — spec section 49 explicitly and unusually lists
    "ARCHIVED -> ACTIVE" among its recommended transitions ("Whether
    archived customers can be reactivated should be explicitly defined"
    — and then explicitly defines it: yes). See
    services/customers.py's VALID_STATUS_TRANSITIONS for the literal,
    closed transition table this spec provides — INACTIVE and SUSPENDED
    only return to ACTIVE directly, never straight to ARCHIVED or to
    each other; a deliberate, spec-mandated simplification, not an
    oversight.
    """

    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    SUSPENDED = "suspended", "Suspended"
    ARCHIVED = "archived", "Archived"


class PreferredContactMethod(models.TextChoices):
    EMAIL = "email", "Email"
    PHONE = "phone", "Phone"
    SMS = "sms", "SMS"
    WHATSAPP = "whatsapp", "WhatsApp"
    NONE = "none", "None"


class CustomerAddressType(models.TextChoices):
    BILLING = "billing", "Billing"
    SHIPPING = "shipping", "Shipping"
    HOME = "home", "Home"
    WORK = "work", "Work"
    OTHER = "other", "Other"
