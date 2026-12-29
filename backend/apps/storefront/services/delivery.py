"""
What delivery to an area costs in this shop, how long it takes and how it is
paid. The shopper chooses one of the courier's areas; its district says which
of the owner's delivery areas ("Kathmandu Valley") it falls in.
"""

from decimal import Decimal

from apps.shipping.services import places

from ..meta import money


def _zone_of(shop, district):
    listed = next((z for z in shop.zones if district in z["districts"]), None)
    return listed or next((z for z in shop.zones if not z["districts"]), None)


def _fee(zone, courier_price):
    """Never less than the owner's fee: where they say so, more if the courier charges more."""
    return money(max(Decimal(zone["fee"]), Decimal(courier_price))) if zone["by_area"] and courier_price is not None else zone["fee"]


def delivery_to(shop, branch):
    found = places.find_branch(branch)
    zone = _zone_of(shop, found[1]) if found else None
    return zone and {**{k: zone[k] for k in ("code", "label", "eta", "cod")}, "fee": _fee(zone, found[0].fee)}


def delivery_areas(shop):
    """Every area this shop sends to, with the fee it charges there."""
    rows = []
    for district in places.delivery_areas():
        zone = _zone_of(shop, district["name"])
        if zone:
            branches = [{**b, "fee": _fee(zone, b["fee"])} for b in district["branches"]]
            rows.append({**district, "eta": zone["eta"], "cod": zone["cod"], "branches": branches})
    return rows
