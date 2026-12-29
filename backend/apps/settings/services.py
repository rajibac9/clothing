"""
Service layer — the ONLY place a settings row is ever created/updated,
mirroring every prior phase's own "one sanctioned entry point"
discipline. Every `update_*` function here:

1. validates every referenced object against `.for_tenant(tenant)` (or
   an equivalent tenant-scoped lookup) before saving — spec sections
   60-61, Development Rule 12;
2. writes a `SettingsChangeLog` row for the handful of SENSITIVE fields
   spec section 69 names explicitly (never for a plain UI preference);
3. never lets a settings change touch a figure another app already
   computed (spec sections 97-98) — every field here is configuration
   an existing module's OWN code reads, never a duplicated calculation.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from .models import (
    BusinessSettings,
    Currency,
    DocumentPrefix,
    DocumentSettings,
    EcommerceSettings,
    POSSettings,
    PurchaseSettings,
    SalesSettings,
    SettingsChangeLog,
    Store,
    StoreAPICredential,
    TaxSettings,
    UserPreference,
)

logger = logging.getLogger("erpfornepal.settings")

# spec section 69 — ONLY these scopes get a persisted change-history row.
AUDITED_SCOPES = frozenset({"tax", "currency", "numbering", "inventory", "payment"})


def _log_change(*, tenant, scope, field_name, old_value, new_value, changed_by):
    if scope not in AUDITED_SCOPES:
        return
    if old_value == new_value:
        return
    SettingsChangeLog.objects.create(
        tenant=tenant, scope=scope, field_name=field_name,
        old_value="" if old_value is None else str(old_value),
        new_value="" if new_value is None else str(new_value),
        changed_by=changed_by,
    )
    logger.info("settings.changed", extra={"tenant_id": tenant.pk, "scope": scope, "field": field_name})


def _apply_fields(instance, fields, *, scope=None, tenant=None, changed_by=None, log_fields=()):
    """Sets each field, logging the ones named in `log_fields` (a subset
    of `fields`) when `scope` is an audited one — the one place every
    `update_*` function below actually mutates+saves a row."""
    update_fields = []
    for field_name, new_value in fields.items():
        old_value = getattr(instance, field_name)
        if old_value == new_value:
            continue
        if scope and field_name in log_fields:
            _log_change(tenant=tenant, scope=scope, field_name=field_name, old_value=old_value, new_value=new_value, changed_by=changed_by)
        setattr(instance, field_name, new_value)
        update_fields.append(field_name)
    if update_fields:
        instance.full_clean()
        instance.save(update_fields=[*update_fields, "updated_at"] if hasattr(instance, "updated_at") else update_fields)
    return instance


# ---------------------------------------------------------------------------
# Business (spec sections 9-13, 47-48; a facade over Tenant + BusinessProfile
# + this app's own BusinessSettings — see business.py's own docstring)
# ---------------------------------------------------------------------------

def get_or_create_business_settings(business):
    settings_row, _ = BusinessSettings.objects.get_or_create(business=business)
    return settings_row


@transaction.atomic
def update_business_profile(*, tenant, business, fields, actor):
    """`fields` may mix Tenant/BusinessProfile/BusinessSettings field
    names freely — the caller (the serializer) already validated the
    shape; this function routes each one to its real owning model."""
    from apps.businesses.models import BusinessProfile

    tenant_fields = {"name", "legal_name", "email", "phone", "logo", "country", "currency", "language", "timezone"}
    profile_fields = {
        "business_type", "registration_number", "tax_number", "website", "description",
        "address_line_1", "address_line_2", "city", "state_province", "postal_code",
    }
    settings_fields = {
        "display_name", "support_email", "alternate_phone", "facebook_url", "instagram_url", "twitter_url",
        "date_format", "time_format", "number_format", "multi_currency_enabled",
    }

    if "currency" in fields:
        _validate_currency_change(tenant=tenant, new_code=fields["currency"], actor=actor)

    tenant_updates = {k: v for k, v in fields.items() if k in tenant_fields}
    if tenant_updates:
        _apply_fields(tenant, tenant_updates, scope="currency", tenant=tenant, changed_by=actor, log_fields={"currency"})

    profile_updates = {k: v for k, v in fields.items() if k in profile_fields}
    if profile_updates:
        profile = BusinessProfile.objects.get(tenant=tenant)
        _apply_fields(profile, profile_updates)

    settings_updates = {k: v for k, v in fields.items() if k in settings_fields}
    if settings_updates:
        settings_row = get_or_create_business_settings(business)
        _apply_fields(settings_row, settings_updates)

    unknown = set(fields) - tenant_fields - profile_fields - settings_fields - {"allowed_currencies"}
    if unknown:
        raise ApplicationError(f"Unknown setting field(s): {sorted(unknown)}.")

    if "allowed_currencies" in fields:
        settings_row = get_or_create_business_settings(business)
        codes = fields["allowed_currencies"]
        currencies = Currency.objects.filter(code__in=codes, is_active=True)
        if currencies.count() != len(set(codes)):
            raise ApplicationError("One or more currency codes are unknown or inactive.")
        settings_row.allowed_currencies.set(currencies)

    return tenant, business


def _validate_currency_change(*, tenant, new_code, actor):
    """spec section 70 — base currency is protected once real financial
    history exists. Never silently allowed to drift out from under
    already-posted amounts."""
    if new_code == tenant.currency:
        return
    if not Currency.objects.filter(code=new_code, is_active=True).exists():
        raise ApplicationError(f"'{new_code}' is not a known, active currency.")
    if _tenant_has_financial_history(tenant):
        raise ApplicationError(
            "This business already has sales, purchases, or accounting entries recorded in "
            f"{tenant.currency} — changing the base currency now would make those records ambiguous. "
            "Contact support if this is genuinely required."
        )


def _tenant_has_financial_history(tenant):
    from apps.accounting.models import JournalEntry
    from apps.purchasing.models import PurchaseOrder
    from apps.sales.models import SalesOrder

    return (
        SalesOrder.objects.filter(tenant=tenant).exists()
        or PurchaseOrder.objects.filter(tenant=tenant).exists()
        or JournalEntry.objects.filter(business__tenant=tenant).exists()
    )


# ---------------------------------------------------------------------------
# Sales / Purchase (spec sections 22-24, 30-31)
# ---------------------------------------------------------------------------

def get_or_create_sales_settings(business):
    row, _ = SalesSettings.objects.get_or_create(business=business)
    return row


@transaction.atomic
def update_sales_settings(*, tenant, business, fields, actor):
    row = get_or_create_sales_settings(business)
    if "default_customer" in fields and fields["default_customer"] is not None:
        _require_same_tenant(fields["default_customer"], "tenant", tenant, "Default customer")
    return _apply_fields(row, fields)


def get_or_create_purchase_settings(business):
    row, _ = PurchaseSettings.objects.get_or_create(business=business)
    return row


@transaction.atomic
def update_purchase_settings(*, tenant, business, fields, actor):
    row = get_or_create_purchase_settings(business)
    if fields.get("default_supplier") is not None:
        _require_same_tenant(fields["default_supplier"], "tenant", tenant, "Default supplier")
    if fields.get("default_warehouse") is not None:
        _require_same_business(fields["default_warehouse"], business, "Default warehouse")
    return _apply_fields(row, fields)


def _require_same_tenant(obj, tenant_attr, tenant, label):
    if getattr(obj, f"{tenant_attr}_id") != tenant.id:
        raise ApplicationError(f"{label} does not belong to this business.")


def _require_same_business(obj, business, label):
    if obj.business_id != business.id:
        raise ApplicationError(f"{label} does not belong to this business.")


# ---------------------------------------------------------------------------
# POS / Documents — business default + branch override (spec sections 62-63)
# ---------------------------------------------------------------------------

def resolve_pos_settings(*, business, branch=None):
    """The ONE place the business-default-then-branch-override hierarchy
    is resolved for POS settings — never re-implemented at a call site."""
    if branch is not None:
        override = POSSettings.objects.filter(business=business, branch=branch).first()
        if override is not None:
            return override
    default, _ = POSSettings.objects.get_or_create(business=business, branch=None)
    return default


@transaction.atomic
def update_pos_settings(*, business, branch, fields):
    if branch is not None:
        row, _ = POSSettings.objects.get_or_create(business=business, branch=branch)
    else:
        row, _ = POSSettings.objects.get_or_create(business=business, branch=None)
    if fields.get("default_warehouse") is not None:
        _require_same_business(fields["default_warehouse"], business, "Default warehouse")
    if fields.get("default_payment_method") is not None:
        method = fields["default_payment_method"]
        if method.tenant_id not in (None, business.tenant_id):
            raise ApplicationError("Default payment method does not belong to this business.")
    return _apply_fields(row, fields)


def resolve_document_settings(*, business, branch=None):
    if branch is not None:
        override = DocumentSettings.objects.filter(business=business, branch=branch).first()
        if override is not None:
            return override
    default, _ = DocumentSettings.objects.get_or_create(business=business, branch=None)
    return default


@transaction.atomic
def update_document_settings(*, business, branch, fields):
    if branch is not None:
        row, _ = DocumentSettings.objects.get_or_create(business=business, branch=branch)
    else:
        row, _ = DocumentSettings.objects.get_or_create(business=business, branch=None)
    return _apply_fields(row, fields)


# ---------------------------------------------------------------------------
# Tax (spec sections 19-21)
# ---------------------------------------------------------------------------

def get_or_create_tax_settings(business):
    row, _ = TaxSettings.objects.get_or_create(business=business)
    return row


@transaction.atomic
def update_tax_settings(*, tenant, business, fields, actor):
    row = get_or_create_tax_settings(business)
    return _apply_fields(row, fields, scope="tax", tenant=tenant, changed_by=actor, log_fields=set(fields))


# ---------------------------------------------------------------------------
# E-commerce (spec sections 51-57, 84)
# ---------------------------------------------------------------------------

def get_or_create_ecommerce_settings(business):
    row, _ = EcommerceSettings.objects.get_or_create(business=business)
    return row


@transaction.atomic
def update_ecommerce_settings(*, business, fields):
    row = get_or_create_ecommerce_settings(business)
    return _apply_fields(row, fields)


@transaction.atomic
def create_store(*, business, name, domain, **sync_modes):
    if Store.objects.filter(domain=domain).exists():
        raise ApplicationError("This domain is already connected to a store.")
    store = Store(business=business, name=name, domain=domain, **sync_modes)
    store.full_clean()
    store.save()
    logger.info("settings.store_created", extra={"store_id": store.pk, "business_id": business.pk})
    return store


@transaction.atomic
def update_store(*, store, fields):
    return _apply_fields(store, fields)


def delete_store(*, store):
    store.delete()


@transaction.atomic
def create_store_credential(*, store):
    """Returns `(credential, raw_secret)` — `raw_secret` must be shown
    to the caller in THIS response only; it is never retrievable again
    (spec section 57)."""
    key_id, raw_secret, secret_hash = StoreAPICredential.generate()
    credential = StoreAPICredential.objects.create(store=store, key_id=key_id, secret_hash=secret_hash)
    logger.info("settings.store_credential_created", extra={"store_id": store.pk, "key_id": key_id})
    return credential, raw_secret


def revoke_store_credential(*, credential, actor):
    from django.utils import timezone

    if not credential.is_active:
        return credential
    credential.is_active = False
    credential.revoked_at = timezone.now()
    credential.revoked_by = actor
    credential.save(update_fields=["is_active", "revoked_at", "revoked_by"])
    logger.info("settings.store_credential_revoked", extra={"credential_id": credential.pk})
    return credential


# ---------------------------------------------------------------------------
# Numbering (spec sections 36-39)
# ---------------------------------------------------------------------------

@transaction.atomic
def set_document_prefix(*, tenant, business, document_type, prefix, actor):
    row = DocumentPrefix.objects.filter(business=business, document_type=document_type).first()
    if row is None:
        row = DocumentPrefix(business=business, document_type=document_type, prefix=prefix)
        row.full_clean()  # validated BEFORE ever reaching the database — get_or_create()'s own create() path skips this
        row.save()
    else:
        _log_change(tenant=tenant, scope="numbering", field_name=document_type, old_value=row.prefix, new_value=prefix, changed_by=actor)
        row.prefix = prefix
        row.full_clean()
        row.save(update_fields=["prefix"])
    return row


def resolve_document_prefix(*, tenant, document_type, default_prefix):
    """Called from `apps.purchasing.services.numbering.next_document_number`
    (an additive, optional lookup on an earlier phase's own function —
    Development Rule 62) — falls back to `default_prefix` (the caller's
    own hardcoded literal) whenever no override is configured."""
    from .resolvers import resolve_business

    business = resolve_business(tenant)
    if business is None:
        return default_prefix
    override = DocumentPrefix.objects.filter(business=business, document_type=document_type).first()
    return override.prefix if override is not None else default_prefix


# ---------------------------------------------------------------------------
# User preferences (spec sections 49-50) — self-scoped, no RBAC permission
# needed beyond tenant membership, mirroring apps.notifications' own
# NotificationSettings precedent from Phase 22.
# ---------------------------------------------------------------------------

def get_or_create_user_preference(*, tenant, user):
    row, _ = UserPreference.objects.get_or_create(tenant=tenant, user=user)
    return row


def update_user_preference(*, tenant, user, fields):
    row = get_or_create_user_preference(tenant=tenant, user=user)
    return _apply_fields(row, fields)


def resolve_user_locale(*, tenant, user):
    """language/timezone actually in effect for this user — their own
    override if set, else the tenant's own (spec section 63's hierarchy)."""
    preference = UserPreference.objects.filter(tenant=tenant, user=user).first()
    language = (preference.language if preference else "") or tenant.language
    timezone_name = (preference.timezone if preference else "") or tenant.timezone
    return {"language": language, "timezone": timezone_name}
