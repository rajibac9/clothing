from django.db import models


class SupplierType(models.TextChoices):
    """Classification only — never a basis for different core behavior,
    the same "metadata, not logic" role apps.businesses.models.BusinessType
    plays for a Tenant's own industry classification (Phase 05
    precedent). Suppliers of every kind share one model."""

    MANUFACTURER = "manufacturer", "Manufacturer"
    WHOLESALER = "wholesaler", "Wholesaler"
    DISTRIBUTOR = "distributor", "Distributor"
    IMPORTER = "importer", "Importer"
    LOCAL_SUPPLIER = "local_supplier", "Local Supplier"
    SERVICE_PROVIDER = "service_provider", "Service Provider"
    OTHER = "other", "Other"


class SupplierStatus(models.TextChoices):
    """A 4-state lifecycle (spec section 7) — the same shape Product's
    own `status` field uses (DRAFT/ACTIVE/INACTIVE/ARCHIVED), not the
    simpler 2-state is_active boolean Branch/Warehouse/Contact/Address
    use, because a supplier genuinely has a 4th, distinct
    "temporarily blocked" state (SUSPENDED) that a plain boolean can't
    express. ARCHIVED is terminal, matching Product's own ARCHIVED."""

    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    SUSPENDED = "suspended", "Suspended"
    ARCHIVED = "archived", "Archived"


class SupplierAddressType(models.TextChoices):
    HEAD_OFFICE = "head_office", "Head Office"
    BILLING = "billing", "Billing"
    SHIPPING = "shipping", "Shipping"
    WAREHOUSE = "warehouse", "Warehouse"
    OTHER = "other", "Other"
