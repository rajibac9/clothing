"""
Nepal Can Move. Addresses, fields and statuses follow the open-source
Laravel-Nepal SDK, which tracks NCM's documents of 2026-05-27. Never run
against their server yet: that needs an NCM token.
"""

from django.conf import settings

from ..models import ShipmentState as S
from .base import Booked, Branch, CourierUnsure, amount, call, clean

STATES = {
    "drop off order created": S.BOOKED,
    "order created": S.BOOKED,
    "pickup order created": S.BOOKED,
    "sent for pickup": S.BOOKED,
    "drop off order collected": S.MOVING,
    "pickup complete": S.MOVING,
    "dispatched": S.MOVING,
    "arrived": S.MOVING,
    "returned to warehouse": S.MOVING,
    "sent for delivery": S.MOVING,
    "delivered": S.DELIVERED,
    "sent to vendor": S.RETURNED,
    "cancelled": S.CANCELLED,
}


class NepalCanMove:
    name = "Nepal Can Move"
    needs_source_branch = True
    lists_addresses = cancels = finds = False

    def configured(self):
        return bool(settings.NCM_API_TOKEN)

    def _call(self, path, body=None):
        return call(f"{settings.NCM_BASE_URL.rstrip('/')}/{path}", headers={"Authorization": f"Token {settings.NCM_API_TOKEN}"}, body=body)

    def branches(self):
        rows = self._call("v2/branches")
        if not isinstance(rows, list):
            raise CourierUnsure("Nepal Can Move's branch list could not be read.")
        return [
            Branch(
                name=row["name"],
                district=clean(row.get("district_name")),
                areas=[clean(a) for a in str(row.get("areas_covered") or "").split(",") if clean(a)],
            )
            for row in rows
            if isinstance(row, dict) and row.get("name")
        ]

    def book(self, parcel, sender):
        to = parcel.recipient
        data = self._call(
            "v1/order/create",
            {
                "name": to["name"],
                "phone": to["phone"],
                "phone2": "",
                "cod_charge": str(parcel.cod_amount),
                "address": ", ".join(filter(None, [to["area"], to["landmark"]])),
                "fbranch": sender.source_branch,
                "branch": parcel.branch,
                "package": parcel.contents,
                "vref_id": parcel.reference,
                "instruction": parcel.instruction,
                "delivery_type": "Pickup/Collect",
                "weight": str(parcel.weight_kg),
            },
        )
        order_id = clean(data.get("orderid")) if isinstance(data, dict) else ""
        if not order_id:
            raise CourierUnsure("Nepal Can Move answered without an order number.")
        return Booked(order_id[:60], charge=amount(data.get("delivery_charge")), status="Pickup Order Created")

    def statuses(self, ids):
        data = self._call("v1/orders/statuses", {"orders": [int(i) for i in ids if i.isdigit()]})
        result = data.get("result") if isinstance(data, dict) else None
        return {str(k): clean(v)[:80] for k, v in result.items() if clean(v)} if isinstance(result, dict) else {}

    def state_of(self, words):
        return STATES.get(clean(words).lower())

    def ask_pickup(self, sender):
        self._call(
            "v2/vendor/ticket/create/new",
            {"ticket_type": "Pickup", "message": f"Please collect our parcels from {sender.pickup_address}.", "branch": sender.source_branch},
        )
