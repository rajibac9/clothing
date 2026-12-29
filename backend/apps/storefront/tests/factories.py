import uuid
from datetime import datetime, timezone
from decimal import Decimal

from apps.inventory.services import create_opening_stock
from apps.products.services import ProductService
from apps.products.tests.factories import make_category, make_product  # noqa: F401
from apps.products.tests.variant_factories import make_variant, make_variant_attribute
from apps.sales.tests.factories import make_tenant_with_warehouse
from apps.settings.services import create_store, create_store_credential, update_ecommerce_settings, update_tax_settings
from apps.shipping.models import CourierBranch
from apps.warehouses.tests.factories import make_warehouse  # noqa: F401

PUBLISHED = {"storefront": {"published": True, "approved": True}}
ZONES = [
    {"code": "valley", "label": "Kathmandu Valley", "fee": "100.00", "eta": "1-2 days", "cod": True},
    {"code": "outside", "label": "Outside the Valley", "fee": "200.00", "eta": "3-5 days", "cod": False},
]
BRANCHES = [
    {"name": "BALUWATAR", "district": "Kathmandu", "municipality": "Kathmandu Metropolitan City", "areas": ["BALUWATAR", "MAHARAJGUNJ"], "fee": 100},
    {"name": "BHARATPUR", "district": "chitawan", "municipality": "Bharatpur Metropolitan City", "areas": [], "fee": 170},
]
BALUWATAR = {"branch": "BALUWATAR", "area": "baluwatar", "municipality": "Kathmandu", "ward": 4, "tole": "Baluwatar", "landmark": "the bakery"}
FAR = {"branch": "BHARATPUR", "area": "Bharatpur", "municipality": "Bharatpur", "tole": "Lions Chowk", "landmark": "the clock"}


class Site:
    """A shop with a website: two sizes of one tee, one warehouse, one key."""

    def __init__(self, domain=None, stock=5):
        then = datetime(2026, 12, 28, tzinfo=timezone.utc)
        CourierBranch.objects.bulk_create([CourierBranch(courier="pickndrop", synced_at=then, **b) for b in BRANCHES], ignore_conflicts=True)
        self.domain = domain or f"shop-{uuid.uuid4().hex[:8]}.test"
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.warehouse.is_default = True
        self.warehouse.save()
        self.tenant.email = "shop@example.com"
        self.tenant.settings = {"fashion_space": {"delivery": {"zones": ZONES}}}
        self.tenant.save()
        update_ecommerce_settings(business=self.business, fields={"enabled": True})
        update_tax_settings(tenant=self.tenant, business=self.business, actor=self.owner, fields={"tax_enabled": True})
        self.store = create_store(business=self.business, name="Site", domain=self.domain)
        self.credential, self.secret = create_store_credential(store=self.store)
        self.size, self.sizes = make_variant_attribute(self.tenant, name="Size", choices=("M", "S"))
        self.product = self.add_product("Boxy tee")
        self.small = self.add_variant(self.product, "S", stock)
        self.medium = self.add_variant(self.product, "M", stock)

    def add_product(self, name, metadata=PUBLISHED, status="active", **fields):
        fields.setdefault("selling_price", Decimal("2260"))
        fields.setdefault("cost_price", Decimal("777"))
        product = make_product(self.tenant, name=name, metadata=metadata, **fields)
        return ProductService.activate_product(product=product) if status == "active" and product.status != "active" else product

    def add_variant(self, product, size, stock=0, **fields):
        variant = make_variant(product, attribute_pairs=[(self.size, self.sizes[size])], status="active", **fields)
        if stock:
            create_opening_stock(warehouse=self.warehouse, variant=variant, quantity=Decimal(stock), performed_by=self.owner)
        return variant

    @property
    def headers(self):
        return {"HTTP_AUTHORIZATION": f"StoreKey {self.credential.key_id}:{self.secret}", "HTTP_X_STORE_DOMAIN": self.domain}

    def order(self, proof, **changes):
        return {
            "idempotency_key": str(uuid.uuid4()),
            "email_proof": proof,
            "name": "Sita  Rai",
            "phone": "+977 981-2345678",
            "address": BALUWATAR,
            "lines": [{"variant_id": str(self.small.public_id), "quantity": 2}],
            "payment_method": "cod",
            "expected_total": "4620.00",
            **changes,
        }


__all__ = ["Site", "make_category", "make_warehouse"]
