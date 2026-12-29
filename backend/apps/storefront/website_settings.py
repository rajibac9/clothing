"""
What an owner chooses for the website, kept in `Tenant.settings.fashion_space`
and edited in the admin app. The checks are the site's own (its
src/worlds/schema.js), made here so a mistake is caught while the owner is
still looking at it, not when a shopper finds the shop closed.
"""

import re
from datetime import date

from django.db import transaction
from rest_framework import serializers

from apps.branches.models import Branch
from apps.payments.providers import fonepay
from apps.settings.models import Store
from apps.shipping.services import places
from apps.tenants.models import Tenant
from apps.warehouses.models import Warehouse, WarehouseType

from .meta import HEX, SLUG, as_dict, money
from .services import catalogue
from .services.shop import zone_districts

DAYS = ("sun", "mon", "tue", "wed", "thu", "fri", "sat")
ARCHETYPES = ("streetwear", "formal", "minimal", "traditional", "bridal", "womenswear")
STORIES = ("c-rack", "b-shutter", "a-gallery")
FRONTAGES = ("shutter", "mall", "upper-floor", "kiosk", "none")
CONTRAST = {"ink": 7, "stone": 3}
CLOCK = re.compile(r"(?:[01]\d|2[0-3]):[0-5]\d")
MOBILE = re.compile(r"(?:00977|977)?9\d{9}")
MAX_ZONES = 6
MAX_CLOSURES = 40


def _luminance(colour):
    parts = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    low, high = sorted((_luminance(a), _luminance(b)))
    return (high + 0.05) / (low + 0.05)


def _mobile(value):
    if value and not MOBILE.fullmatch(re.sub(r"\D", "", value)):
        raise serializers.ValidationError("Enter a Nepali mobile number, like 9812345678.")
    return value


class ColoursSerializer(serializers.Serializer):
    ground = serializers.RegexField(HEX)
    ink = serializers.RegexField(HEX)
    stone = serializers.RegexField(HEX)
    earth = serializers.RegexField(HEX)

    def validate(self, colours):
        for name, least in CONTRAST.items():
            if contrast(colours[name], colours["ground"]) < least:
                raise serializers.ValidationError({name: "Too close to the background to read easily. Pick a darker or lighter one."})
        return colours


class ContactSerializer(serializers.Serializer):
    whatsapp = serializers.CharField(max_length=30, validators=[_mobile])
    viber = serializers.CharField(max_length=30, required=False, allow_blank=True, allow_null=True, validators=[_mobile])
    order_channel = serializers.ChoiceField(choices=("whatsapp", "viber"), default="whatsapp")

    def validate(self, contact):
        if contact["order_channel"] == "viber" and not contact.get("viber"):
            raise serializers.ValidationError({"viber": "Needed when orders come by Viber."})
        return {**contact, "viber": contact.get("viber") or None}


class SinceSerializer(serializers.Serializer):
    ad = serializers.IntegerField(min_value=1800, max_value=2200)
    bs = serializers.IntegerField(min_value=1850, max_value=2260)


class ZoneSerializer(serializers.Serializer):
    code = serializers.RegexField(r"^[\w-]{1,40}$")
    label = serializers.CharField(max_length=60)
    label_ne = serializers.CharField(max_length=60, required=False, allow_blank=True, allow_null=True)
    short = serializers.CharField(max_length=16, required=False, allow_blank=True, allow_null=True)
    fee = serializers.CharField(max_length=12)
    eta = serializers.CharField(max_length=24)
    cod = serializers.BooleanField()
    by_area = serializers.BooleanField(default=False, help_text="Charge more than `fee` where the courier's own price is higher.")
    districts = serializers.ListField(child=serializers.ChoiceField(choices=places.district_names()), default=list, help_text="None: everywhere else.")

    def validate_fee(self, value):
        fee = money(value)
        if fee is None:
            raise serializers.ValidationError("Enter an amount in rupees, like 100.")
        return fee

    def validate(self, zone):
        return {**zone, "label_ne": zone.get("label_ne") or None, "short": zone.get("short") or None}


class DeliverySerializer(serializers.Serializer):
    zones = ZoneSerializer(many=True, max_length=MAX_ZONES)

    def validate_zones(self, zones):
        if len({z["code"] for z in zones}) != len(zones):
            raise serializers.ValidationError("Two areas have the same code.")
        if sum(not z["districts"] for z in zones) > 1:
            raise serializers.ValidationError("Only one area can be for everywhere else. Choose the districts of the others.")
        named = [d for z in zones for d in set(z["districts"])]
        twice = sorted({d for d in named if named.count(d) > 1})
        if twice:
            raise serializers.ValidationError(f"{twice[0]} is in two areas.")
        return zones


class PaymentsSerializer(serializers.Serializer):
    online = serializers.BooleanField(help_text="Shoppers may pay by QR.")
    advance = serializers.ChoiceField(choices=("none", "delivery"), default="none", help_text="What a cash order pays by QR first.")

    def validate(self, payments):
        if payments["advance"] != "none" and not payments["online"]:
            raise serializers.ValidationError({"advance": "The delivery fee is paid by QR, so switch that on too."})
        return payments


class PolicySerializer(serializers.Serializer):
    return_days = serializers.IntegerField(min_value=7, max_value=365)
    complaints_phone = serializers.CharField(max_length=30, required=False, allow_blank=True, allow_null=True)


class LocationSerializer(serializers.Serializer):
    frontage = serializers.ChoiceField(choices=FRONTAGES, default="shutter")
    landmark = serializers.CharField(max_length=120, required=False, allow_blank=True, allow_null=True)


class LegalSerializer(serializers.Serializer):
    docscp_no = serializers.CharField(max_length=60, required=False, allow_blank=True, allow_null=True)


class CommerceSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField(allow_null=True)


class WebsiteSettingsSerializer(serializers.Serializer):
    """Every section is optional; one that is sent replaces that section."""

    archetype = serializers.ChoiceField(choices=ARCHETYPES)
    story = serializers.ChoiceField(choices=STORIES)
    tokens = ColoursSerializer()
    brand_name_ne = serializers.CharField(max_length=80, allow_blank=True, allow_null=True)
    since = SinceSerializer(allow_null=True)
    colophon = serializers.CharField(max_length=80, allow_blank=True, allow_null=True)
    hero_piece = serializers.CharField(max_length=120, allow_blank=True, allow_null=True)
    contact = ContactSerializer()
    delivery = DeliverySerializer()
    payments = PaymentsSerializer()
    policy = PolicySerializer()
    locations = serializers.DictField(child=LocationSerializer())
    hours = serializers.DictField()
    closures = serializers.DictField()
    commerce = CommerceSerializer()
    legal = LegalSerializer()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Not `partial=True`: that would also excuse a section from its own required fields.
        for field in self.fields.values():
            field.required = False

    def validate_payments(self, value):
        if value["online"] and fonepay.account_of(self.context["business"].tenant) is None:
            raise serializers.ValidationError({"online": "This shop has no Fonepay merchant account on the server yet."})
        return value

    def _own_branches(self, by_code):
        known = set(Branch.objects.filter(business=self.context["business"]).values_list("code", flat=True))
        unknown = set(by_code) - known
        if unknown:
            raise serializers.ValidationError(f"There is no branch {', '.join(sorted(unknown))}.")
        return by_code

    def validate_locations(self, value):
        return self._own_branches(value)

    def validate_hero_piece(self, value):
        if value and not SLUG.fullmatch(value):
            raise serializers.ValidationError("Choose a piece from the list.")
        return value

    def validate_colophon(self, value):
        if value and re.search(r"[\r\n]", value):
            raise serializers.ValidationError("One line only.")
        return value

    def validate_hours(self, value):
        for code, week in self._own_branches(value).items():
            if not isinstance(week, dict) or set(week) != set(DAYS):
                raise serializers.ValidationError(f"{code}: every day is needed. A closed day is an empty list.")
            for day, spans in week.items():
                ok = isinstance(spans, list) and all(
                    isinstance(s, list) and len(s) == 2 and all(isinstance(t, str) and CLOCK.fullmatch(t) for t in s) and s[0] < s[1] for s in spans
                )
                if not ok:
                    raise serializers.ValidationError(f"{code}, {day}: the closing time must be after the opening time.")
        return value

    def validate_closures(self, value):
        for code, days in self._own_branches(value).items():
            if not isinstance(days, list) or len(days) > MAX_CLOSURES:
                raise serializers.ValidationError(f"{code}: up to {MAX_CLOSURES} closed days.")
            seen = set()
            for row in map(as_dict, days):
                label, day = row.get("label"), row.get("date")
                try:
                    date.fromisoformat(day)
                except (TypeError, ValueError):
                    raise serializers.ValidationError(f"{code}: choose a date for every closed day.") from None
                if day in seen or not isinstance(label, str) or not label.strip() or len(label) > 40:
                    raise serializers.ValidationError(f"{code}: each closed day needs its own date and a short reason.")
                seen.add(day)
        return value

    def validate_commerce(self, value):
        chosen = value["warehouse_id"]
        if chosen and not usable_warehouses(self.context["business"]).filter(public_id=chosen).exists():
            raise serializers.ValidationError("Choose one of your own warehouses.")
        return {"warehouse_id": str(chosen) if chosen else None}


def usable_warehouses(business):
    return Warehouse.objects.filter(business=business, is_active=True).exclude(warehouse_type=WarehouseType.TRANSIT)


@transaction.atomic
def update(*, tenant, data):
    """Only the sections sent change; anything else kept there stays."""
    row = Tenant.objects.select_for_update().get(pk=tenant.pk)
    own = dict(as_dict(as_dict(row.settings).get("fashion_space")))
    data = dict(data)
    if "brand_name_ne" in data:
        own["brand"] = {**as_dict(own.get("brand")), "name_ne": data.pop("brand_name_ne") or None}
    for text in ("colophon", "hero_piece"):
        if text in data:
            data[text] = data[text] or None
    for merged in ("policy", "legal", "commerce"):
        if merged in data:
            data[merged] = {**as_dict(own.get(merged)), **data[merged]}
    if "locations" in data:  # a photo or phone kept beside a branch is not lost
        before = as_dict(own.get("locations"))
        data["locations"] = {**before, **{code: {**as_dict(before.get(code)), **new} for code, new in data["locations"].items()}}
    row.settings = {**as_dict(row.settings), "fashion_space": {**own, **data}}
    row.save(update_fields=["settings", "updated_at"])
    tenant.settings = row.settings


def problems(shop, pieces):
    """What still keeps shoppers out, or keeps them from ordering, in the order to fix it."""
    own = shop.owner_settings
    hours = as_dict(own.get("hours"))
    branches = Branch.objects.filter(business=shop.business, is_active=True, code__in=list(hours))
    open_shops = [b for b in branches if b.address_line_1 and b.city]
    checks = [
        (own.get("archetype") in ARCHETYPES, "style", "Choose what kind of shop it is."),
        (ColoursSerializer(data=own.get("tokens") or {}).is_valid(), "style", "Choose the four colours."),
        (ContactSerializer(data=own.get("contact") or {}).is_valid(), "contact", "Add the WhatsApp number shoppers write to."),
        (PolicySerializer(data=own.get("policy") or {}).is_valid(), "contact", "Say how many days a shopper has to return something (7 or more)."),
        (bool(open_shops), "hours", "Give at least one branch opening hours, a street and a city."),
        (bool(shop.zones), "delivery", "Add where you deliver and what it costs."),
        (usable_warehouses(shop.business).filter(**_chosen(own)).exists(), "delivery", "Choose the warehouse the website sells from."),
        (Store.objects.filter(business=shop.business, is_active=True).exists(), "store", "Connect the website's address."),
        (shop.ecommerce.enabled, "store", "Turn e-commerce on, so shoppers can order."),
        (bool(pieces), "products", "Show at least one product on the website."),
    ]
    return [{"section": section, "message": message} for ok, section, message in checks if not ok]


def _chosen(own):
    warehouse = as_dict(own.get("commerce")).get("warehouse_id")
    return {"public_id": warehouse} if warehouse else {"is_default": True}


def _delivery(own):
    zones = as_dict(own.get("delivery")).get("zones")
    if not isinstance(zones, list):
        return own.get("delivery")
    return {"zones": [{**z, "districts": zone_districts(z), "by_area": z.get("by_area") is True} for z in map(as_dict, zones)]}


def describe(shop):
    own = shop.owner_settings
    report = catalogue.health(shop)
    pieces = [
        {"id": p["id"], "slug": p["slug"], "name": p["name"], "price": p["price"], "photo": (p["cutout"] or p["image"] or {}).get("url")}
        for p in catalogue.list_pieces(shop)
    ]
    sections = [name for name in WebsiteSettingsSerializer().fields if name != "brand_name_ne"]
    return {
        **{key: own.get(key) for key in sections},
        "delivery": _delivery(own),
        "districts": places.district_names(),
        "fonepay_ready": fonepay.account_of(shop.tenant) is not None,
        "brand_name_ne": as_dict(own.get("brand")).get("name_ne"),
        "branches": [
            {"code": b.code, "name": b.name, "street": b.address_line_1, "city": b.city}
            for b in Branch.objects.filter(business=shop.business, is_active=True).order_by("-is_default", "name")
        ],
        "warehouses": [{"id": str(w.public_id), "name": w.name, "is_default": w.is_default} for w in usable_warehouses(shop.business)],
        "pieces": pieces,
        "hidden": report["hidden"],
        "problems": problems(shop, pieces),
    }
