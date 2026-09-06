"""
BusinessProfile — the business's identity/registration information,
extending Tenant rather than duplicating it.

ARCHITECTURE DECISION (Phase 05 spec sections 32-34 explicitly ask for
this to be inspected and explained before touching models):

Phase 02 already made `Tenant` the isolated business/store itself — it
already carries `name`, `legal_name`, `email`, `phone`, `logo`,
`country`, `timezone`, `currency`, `language`, and lifecycle `status`.
That is precisely what section 33 describes as "Tenant = one customer's
retail business/store". Creating a separate `Business` model with its
own name/email/phone/currency/etc. would duplicate Tenant, require two
places to keep in sync, and reintroduce the exact "Tenant vs Business"
confusion Phase 02 was built to resolve.

So: **`BusinessProfile` is a `OneToOneField` extension of `Tenant`**,
holding ONLY the fields Tenant doesn't already have — registration
number, tax number, business type classification, website, description,
and a full postal address. It has no `is_active` of its own either:
Tenant.status is already the single source of truth for whether this
business is operating (see Tenant.is_accessible) — a second, independent
active flag here would be one more thing that could drift out of sync.

    Tenant (isolation boundary + core identity + lifecycle)
      └── BusinessProfile (registration/tax/address detail, 1:1)
            ├── Branch (BusinessOwnedModel)
            │     └── Warehouse (BusinessOwnedModel, branch optional)
            └── Warehouse (branch=None — a central warehouse)

`BusinessOwnedModel` here is the Business-level analogue of
apps.tenants.models.TenantOwnedModel: Branch and Warehouse inherit it
instead of TenantOwnedModel because BusinessProfile is already uniquely
1:1 with Tenant — adding a *second*, independent `tenant` FK directly to
Branch/Warehouse would risk the two disagreeing (branch.tenant !=
branch.business.tenant) for zero benefit. Its `.for_tenant(tenant)`
queryset method has the same name/signature as TenantOwnedModel's for
exactly one reason: apps.tenants.mixins.TenantScopedQuerySetMixin calls
`.for_tenant(...)` on whatever queryset a ViewSet declares, and this way
it works unchanged for Branch/Warehouse ViewSets too — it just resolves
one join deeper (`business__tenant`) instead of a direct column.
"""

from django.db import models


class BusinessType(models.TextChoices):
    """Classification only — never a basis for different core behavior.
    The ERP stays industry-neutral (Phase 05 spec section 53); this is
    metadata a future catalog/reporting UI can filter or label by."""

    GENERAL_RETAIL = "general_retail", "General Retail"
    FASHION = "fashion", "Fashion"
    FOOTWEAR = "footwear", "Footwear"
    ELECTRONICS = "electronics", "Electronics"
    GROCERY = "grocery", "Grocery"
    COSMETICS = "cosmetics", "Cosmetics"
    FURNITURE = "furniture", "Furniture"
    JEWELRY = "jewelry", "Jewelry"
    BOOKS = "books", "Books & Stationery"
    OTHER = "other", "Other"


class BusinessOwnedQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        """The one sanctioned way to scope a business-owned queryset
        (Branch, Warehouse, ...) to a tenant. See TenantOwnedQuerySet
        (apps.tenants.models.base) for the direct-tenant equivalent."""
        return self.filter(business__tenant=tenant)


class BusinessOwnedManager(models.Manager):
    def get_queryset(self):
        return BusinessOwnedQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class BusinessOwnedModel(models.Model):
    """Abstract base for models owned by a Business (Branch, Warehouse).
    See this module's docstring for why these inherit this instead of
    apps.tenants.models.TenantOwnedModel."""

    business = models.ForeignKey(
        "businesses.BusinessProfile",
        on_delete=models.CASCADE,
        related_name="%(app_label)s_%(class)s_set",
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = BusinessOwnedManager()

    class Meta:
        abstract = True


class BusinessProfile(models.Model):
    """
    One per Tenant (enforced by the OneToOneField itself — Postgres gives
    this a unique index for free, satisfying spec section 35's "unique
    tenant/business profile" requirement with no extra constraint needed).
    """

    tenant = models.OneToOneField(
        "tenants.Tenant",
        on_delete=models.CASCADE,
        related_name="business_profile",
    )
    business_type = models.CharField(
        max_length=20, choices=BusinessType.choices, default=BusinessType.GENERAL_RETAIL
    )
    registration_number = models.CharField(max_length=100, blank=True)
    tax_number = models.CharField(max_length=100, blank=True)
    website = models.URLField(blank=True)
    description = models.TextField(blank=True)

    address_line_1 = models.CharField(max_length=255, blank=True)
    address_line_2 = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state_province = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Business profile for {self.tenant}"
