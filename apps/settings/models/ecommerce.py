"""
E-commerce settings (spec sections 51-57, 84). `EcommerceSettings` is
ONE row per business (tenant-wide toggles); `Store` is MANY rows per
business (spec section 52/84 — "a tenant may have multiple websites"),
each an independently-configured connected storefront; `StoreAPICredential`
is MANY rows per store (rotation/revocation, spec section 57).

No actual sync engine, publishing pipeline, or e-commerce API client
exists in this project — this is deliberately the SETTINGS/scaffolding
layer spec section 51 asks for ("prepare settings"), never the
integration itself (spec section 53: "publishing logic belongs to the
product/e-commerce integration layer... settings only control behavior").
"""

import hashlib
import secrets
import uuid

from django.db import models

from apps.businesses.models import BusinessOwnedModel

from ..choices import InventorySyncMode, PriceSyncMode


class EcommerceSettings(BusinessOwnedModel):
    enabled = models.BooleanField(default=False)
    auto_publish_products = models.BooleanField(default=False)
    require_publish_approval = models.BooleanField(default=True)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], name="unique_ecommerce_settings_per_business"),
        ]

    def __str__(self):
        return f"E-commerce settings for {self.business_id}"


class Store(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=150)
    domain = models.CharField(max_length=255, unique=True, help_text="e.g. 'www.fancystore.com' — globally unique (a real domain can only ever point at one storefront).")
    is_active = models.BooleanField(default=True)
    inventory_sync_mode = models.CharField(max_length=10, choices=InventorySyncMode.choices, default=InventorySyncMode.MANUAL)
    price_sync_mode = models.CharField(max_length=20, choices=PriceSyncMode.choices, default=PriceSyncMode.ERP_PRICE)

    class Meta(BusinessOwnedModel.Meta):
        indexes = [models.Index(fields=["business", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.domain})"


class StoreAPICredential(models.Model):
    """spec section 57. `secret_hash` is a SHA-256 digest — the raw
    secret is generated once (`services.create_store_credential`),
    returned to the caller EXACTLY ONCE in that response, and never
    stored or retrievable again (the same "never return a secret again
    after creation" discipline every real API-key system uses). Plain
    `models.Model` — tenant reached via `store.business.tenant`."""

    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="api_credentials")
    key_id = models.CharField(max_length=40, unique=True, help_text="Public identifier — safe to display/log.")
    secret_hash = models.CharField(max_length=64)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["store", "is_active"])]

    def __str__(self):
        return f"Credential {self.key_id} for {self.store_id}"

    @staticmethod
    def generate():
        """Returns `(key_id, raw_secret, secret_hash)` — `raw_secret` is
        shown to the caller exactly once and never persisted anywhere."""
        key_id = f"key_{secrets.token_hex(8)}"
        raw_secret = secrets.token_urlsafe(32)
        secret_hash = hashlib.sha256(raw_secret.encode()).hexdigest()
        return key_id, raw_secret, secret_hash
