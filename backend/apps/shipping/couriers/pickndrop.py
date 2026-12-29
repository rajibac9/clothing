"""
Pick & Drop (their "logi360" system, built on Frappe).

There are no public documents. What is here was seen on the live server on
2026-12-28 (branches, both kinds of error), or comes from an earlier system of
ours that used the same calls (booking, status, pickup) and is NOT yet proven:

- Errors often come as 200 with {"message": {"status": "error", "message": "…"}}.
- Their "v2" addresses may answer under "data" where the others use "message".
"""

from urllib.parse import urlencode

from django.conf import settings

from ..models import ShipmentState as S
from .base import Booked, Branch, CourierRefused, CourierUnsure, amount, call, clean, web_link

NOT_PLACES = {"EXTRA", "INDIA"}  # entries in their list that no rider can go to
STATES = {
    "open": S.BOOKED,
    "delivered": S.DELIVERED,
    "returned": S.RETURNED,
    "returned to vendor": S.RETURNED,
    "cancelled": S.CANCELLED,
    "canceled": S.CANCELLED,
}


class PickAndDrop:
    name = "Pick & Drop"
    needs_source_branch = False

    def configured(self):
        return bool(settings.PICKNDROP_API_KEY and settings.PICKNDROP_API_SECRET)

    def _call(self, method, *, v2=False, query=None, body=None):
        url = f"{settings.PICKNDROP_BASE_URL.rstrip('/')}/api/{'v2/' if v2 else ''}method/logi360.api.{method}"
        headers = {"Authorization": f"token {settings.PICKNDROP_API_KEY}:{settings.PICKNDROP_API_SECRET}"}
        answer = call(f"{url}?{urlencode(query)}" if query else url, headers=headers, body=body)
        inner = answer.get("message", answer.get("data")) if isinstance(answer, dict) else None
        if isinstance(inner, dict):
            if clean(inner.get("status")).lower() in ("error", "failed", "fail"):
                words = clean(inner.get("message"))[:250]
                if "vendor not found" in words.lower():
                    words = "Pick & Drop has not linked our key to a vendor account yet. Ask them to link it."
                raise CourierRefused(words or "Pick & Drop refused it.")
            return inner.get("data", inner)
        return inner

    def branches(self):
        data = self._call("get_branches")
        rows = data.get("branches") if isinstance(data, dict) else data
        if not isinstance(rows, list):
            raise CourierUnsure("Pick & Drop's branch list could not be read.")
        return [
            Branch(
                name=row["name"],
                district=clean(row.get("district")),
                municipality=clean(row.get("municipality")),
                areas=[clean(a) for a in row.get("area") or [] if clean(a)],
                is_active=row.get("status") == "Active" and bool(clean(row.get("district"))) and row["name"] not in NOT_PLACES,
            )
            for row in rows
            if isinstance(row, dict) and row.get("name")
        ]

    def book(self, parcel, sender):
        to = parcel.recipient
        body = {
            "customerName": to["name"],
            "primaryMobileNo": to["phone"],
            "destinationBranch": parcel.branch,
            "destinationCityArea": to["area"],
            "landmark": to["landmark"],
            "codAmount": float(parcel.cod_amount),
            "orderDescription": parcel.contents,
            "vendorTrackingNumber": parcel.reference,
            "weight": float(parcel.weight_kg),
            "instruction": parcel.instruction,
            "ref": "ERPFORNEPAL",
            "orderType": "Regular",
            **({"customerLatitude": to["latitude"], "customerLongitude": to["longitude"]} if to.get("latitude") else {}),
            **({"express_delivery": 1} if parcel.express else {}),
            **({"businessAddress": sender.pickup_address} if sender.pickup_address else {}),
        }
        data = self._call("create_order", v2=True, body=body)
        data = data[0] if isinstance(data, list) and data else data
        data = data if isinstance(data, dict) else {}
        order_id = clean(data.get("orderID") or data.get("order_id"))
        if not order_id:
            raise CourierUnsure("Pick & Drop answered without an order number.")
        return Booked(order_id[:60], web_link(data.get("tracking_url")), amount(data.get("delivery_charge")), clean(data.get("status"))[:80] or "Open")

    def statuses(self, ids):
        found = {}
        for order_id in ids:
            data = self._call("get_order_details", query={"order_id": order_id})
            data = data[0] if isinstance(data, list) and data else data
            if isinstance(data, dict) and clean(data.get("status")):
                found[order_id] = clean(data["status"])[:80]
        return found

    def state_of(self, words):
        return STATES.get(clean(words).lower())

    def ask_pickup(self, sender):
        self._call("pickup_notification", v2=True, body={"vendor_address": sender.pickup_address})
