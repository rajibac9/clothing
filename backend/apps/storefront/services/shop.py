"""The shop behind a website: its settings, delivery areas and warehouse."""

from dataclasses import dataclass
from functools import cached_property

from apps.settings.models import EcommerceSettings, TaxSettings
from apps.warehouses.models import Warehouse, WarehouseType

from ..exceptions import StorefrontError
from ..meta import as_dict, money


VALLEY = ["Kathmandu", "Lalitpur", "Bhaktapur"]


def zone_districts(row):
    """The districts a delivery area is for; none means everywhere else. An area
    saved as "valley" before districts were asked for means the Valley's three."""
    own = row.get("districts")
    return [d for d in own if isinstance(d, str)] if isinstance(own, list) else VALLEY if row.get("code") == "valley" else []


@dataclass
class Shop:
    """Everything one request needs to know about the shop, read once."""

    store: object

    @property
    def business(self):
        return self.store.business

    @property
    def tenant(self):
        return self.store.business.tenant

    @cached_property
    def owner_settings(self):
        """`Tenant.settings.fashion_space`: what the owner chose for the website."""
        return as_dict(as_dict(self.tenant.settings).get("fashion_space"))

    @cached_property
    def ecommerce(self):
        return EcommerceSettings.objects.filter(business=self.business).first() or EcommerceSettings(business=self.business)

    @cached_property
    def tax(self):
        return TaxSettings.objects.filter(business=self.business).first() or TaxSettings(business=self.business)

    @cached_property
    def warehouse(self):
        """The one warehouse the website sells from: the owner's choice, else
        the default. Never stock in transit, and never a sum of all of them."""
        usable = Warehouse.objects.filter(business=self.business, is_active=True).exclude(warehouse_type=WarehouseType.TRANSIT)
        chosen = as_dict(self.owner_settings.get("commerce")).get("warehouse_id")
        if chosen:
            found = next((w for w in usable if str(w.public_id) == str(chosen)), None)
        else:
            found = next((w for w in usable if w.is_default), None)
        if found is None:
            raise StorefrontError("This shop has no warehouse to sell from yet.", code="no_warehouse", status_code=503)
        return found

    @property
    def _payments(self):
        return as_dict(self.owner_settings.get("payments"))

    @property
    def pays_online(self):
        """The owner lets shoppers pay by QR."""
        return self._payments.get("online") is True

    @property
    def asks_delivery_first(self):
        """The owner asks for the delivery fee by QR before a cash order counts."""
        return self.pays_online and self._payments.get("advance") == "delivery"

    @cached_property
    def zones(self):
        """Delivery areas with a usable code and fee."""
        rows = as_dict(self.owner_settings.get("delivery")).get("zones")
        zones = []
        for row in rows if isinstance(rows, list) else []:
            row = as_dict(row)
            fee = money(row.get("fee")) if isinstance(row.get("fee"), str) else None
            if isinstance(row.get("code"), str) and row["code"] and fee is not None:
                zones.append(
                    {
                        "code": row["code"][:40],
                        "label": str(row.get("label") or row["code"])[:120],
                        "fee": fee,
                        "eta": str(row.get("eta") or "")[:120],
                        "cod": row.get("cod") is True,
                        "by_area": row.get("by_area") is True,
                        "districts": zone_districts(row),
                    }
                )
        return zones
