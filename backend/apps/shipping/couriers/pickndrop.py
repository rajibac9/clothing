"""
Pick & Drop (their "logi360" system, built on Frappe).

Follows their API pages as the founder sent them on 2026-12-29. Seen working on
their servers: branches, pickup addresses, the answer for an unknown order, and
both kinds of error. Booking, cancelling and pickups are NOT yet proven there.

- The reference we book with can be asked for like an order number, so a lost
  answer can be looked up. Their pages say so; it is not yet proven either.
- Their list of status words is not on those pages. Unknown words change nothing.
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
    lists_addresses = cancels = finds = True

    def configured(self):
        return bool(settings.PICKNDROP_API_KEY and settings.PICKNDROP_API_SECRET)

    def _call(self, method, *, v2=False, query=None, body=None, verb=None):
        url = f"{settings.PICKNDROP_BASE_URL.rstrip('/')}/api/{'v2/' if v2 else ''}method/logi360.api.{method}"
        headers = {"Authorization": f"token {settings.PICKNDROP_API_KEY}:{settings.PICKNDROP_API_SECRET}"}
        answer = call(f"{url}?{urlencode(query)}" if query else url, headers=headers, body=body, method=verb)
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

    def addresses(self):
        """The pickup addresses saved in the account, of every shop that shares it."""
        data = self._call("business_address")
        rows = data.get("addresses") if isinstance(data, dict) else None
        if not isinstance(rows, list):
            raise CourierUnsure("Pick & Drop's pickup addresses could not be read.")
        return list(dict.fromkeys(a for a in rows if isinstance(a, str) and a.strip()))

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

    def _details(self, number):
        data = self._call("get_order_details", query={"order_id": number})
        data = data[0] if isinstance(data, list) and data else data
        return data if isinstance(data, dict) else {}

    def find(self, reference):
        try:
            data = self._details(reference)
        except CourierRefused as exc:
            if "no order" in str(exc).lower():
                return None
            raise
        if clean(data.get("reference_id")) != reference or not clean(data.get("order_name")):
            return None  # some other parcel
        return Booked(clean(data["order_name"])[:60], charge=amount(data.get("delivery_amount")), status=clean(data.get("status"))[:80])

    def cancel(self, order_id):
        self._call("cancel_order", body={"orderID": order_id}, verb="PUT")

    def statuses(self, ids):
        found = {}
        for order_id in ids:
            data = self._details(order_id)
            if clean(data.get("status")):
                found[order_id] = clean(data["status"])[:80]
        return found

    def state_of(self, words):
        return STATES.get(clean(words).lower())

    def ask_pickup(self, sender):
        self._call("pickup_notification", v2=True, body={"vendor_address": sender.pickup_address})
