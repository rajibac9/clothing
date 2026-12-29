"""The shop itself as the website shows it. The site validates it before use."""

from apps.branches.models import Branch
from apps.settings.models import BusinessSettings

from ..meta import as_dict, media_url
from . import online_pay


def _coordinate(value):
    return format(value.normalize(), "f")


def _location(branch, extra):
    located = branch.latitude and branch.longitude
    lat, lng = (_coordinate(branch.latitude), _coordinate(branch.longitude)) if located else (None, None)
    return {
        "code": branch.code,
        "name": branch.name,
        "street": ", ".join(filter(None, [branch.address_line_1, branch.address_line_2])),
        "city": branch.city,
        "frontage": extra.get("frontage"),
        "landmark": extra.get("landmark"),
        "shopFrontPhoto": media_url(extra.get("shop_front_photo")),
        "phone": extra.get("phone") or branch.phone,
        "mapUrl": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=18/{lat}/{lng}" if located else None,
    }


def get_world(shop):
    tenant, business, own = shop.tenant, shop.business, shop.owner_settings
    details = BusinessSettings.objects.filter(business=business).first() or BusinessSettings(business=business)
    hours, closures, extras = (as_dict(own.get(k)) for k in ("hours", "closures", "locations"))
    contact, policy, secrets, delivery = (as_dict(own.get(k)) for k in ("contact", "policy", "secrets", "delivery"))

    # A branch is a shop only once the owner gave it opening hours.
    branches = [b for b in Branch.objects.filter(business=business, is_active=True) if b.code in hours]
    branches.sort(key=lambda b: not b.is_default)
    locations = [_location(b, as_dict(extras.get(b.code))) for b in branches]
    codes = [b.code for b in branches]

    world = {
        "host": shop.store.domain.lower(),
        "brand": {"name": details.display_name or tenant.name, "nameNe": as_dict(own.get("brand")).get("name_ne")},
        "archetype": own.get("archetype"),
        "tokens": own.get("tokens"),
        "story": own.get("story") or "b-shutter",
        "scene": own.get("scene"),
        "since": own.get("since"),
        "coverLine": own.get("cover_line"),
        "colophon": own.get("colophon"),
        "contact": {
            "whatsapp": contact.get("whatsapp"),
            "viber": contact.get("viber"),
            "orderChannel": contact.get("order_channel") or "whatsapp",
            "email": details.support_email or tenant.email or None,
        },
        "heroPiece": own.get("hero_piece"),
        "policy": {"returnDays": policy.get("return_days"), "complaintsPhone": policy.get("complaints_phone")},
        "locations": locations,
        "hours": {code: hours[code] for code in codes},
        "closures": {
            code: [{"date": as_dict(c).get("date"), "label": as_dict(c).get("label")} for c in closures[code]]
            for code in codes
            if isinstance(closures.get(code), list)
        },
        "rooms": {"atelier": {"enabled": as_dict(as_dict(own.get("rooms")).get("atelier")).get("enabled") is True}},
        "secrets": {"enabled": secrets.get("enabled") is True, "items": secrets.get("items")},
        # A shop that charges no VAT must not claim its prices include it.
        "commerce": {"enabled": shop.ecommerce.enabled, "vat": shop.tax.tax_enabled, "payFirst": "delivery" if online_pay.ready(shop) and shop.asks_delivery_first else None},
        "legal": {
            "name": tenant.legal_name or tenant.name,
            "pan": business.tax_number or None,
            "docscpNo": as_dict(own.get("legal")).get("docscp_no"),
        },
    }
    zones = delivery.get("zones")
    if isinstance(zones, list):
        world["delivery"] = {
            "zones": [
                {
                    "code": z.get("code"),
                    "label": z.get("label"),
                    "labelNe": z.get("label_ne"),
                    "short": z.get("short"),
                    "fee": z.get("fee"),
                    "eta": z.get("eta"),
                    "cod": z.get("cod"),
                    "byArea": z.get("by_area") is True,
                }
                for z in map(as_dict, zones)
            ]
        }
    return world
