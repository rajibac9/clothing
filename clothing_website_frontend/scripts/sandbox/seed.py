"""
Seeds the sandbox database with Closet Nepal, from this repo's fixtures, only
through the backend's own service layer: what an owner could enter today.
Run by up.mjs. Prints one JSON line.
"""
import json
import os
import sys
from decimal import Decimal
from pathlib import Path

import django

django.setup()

from django.core.files.uploadedfile import SimpleUploadedFile  # noqa: E402
from django.utils import timezone  # noqa: E402

from apps.accounts.models import User, UserStatus  # noqa: E402
from apps.branches.services import BranchService  # noqa: E402
from apps.businesses.services import BusinessProfileService  # noqa: E402
from apps.inventory.services.reservations import reserve_stock  # noqa: E402
from apps.inventory.services.stock import create_opening_stock  # noqa: E402
from apps.products.models import AttributeDefinition, Category  # noqa: E402
from apps.products.services import ProductService  # noqa: E402
from apps.products.services.attribute import AttributeService  # noqa: E402
from apps.products.services.attribute_option import AttributeOptionService  # noqa: E402
from apps.products.services.category import CategoryService  # noqa: E402
from apps.products.services.variant import ProductVariantService  # noqa: E402
from apps.roles.models import STORE_OWNER_ROLE_CODE, Role, TenantMembershipRole  # noqa: E402
from apps.roles.services import RoleService  # noqa: E402
from apps.settings.services import (  # noqa: E402
    create_store, create_store_credential, update_business_profile, update_ecommerce_settings, update_tax_settings,
)
from apps.storefront.models import SiteRefresh  # noqa: E402
from apps.shipping.models import ShopCourier  # noqa: E402
from apps.tenants.services import TenantService  # noqa: E402
from apps.warehouses.services import WarehouseService  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
world = json.loads((REPO / "src/worlds/fixtures/closet-nepal.json").read_text(encoding="utf8"))
cat = json.loads((REPO / "src/lib/backend/fixtures/catalogue/closet-nepal.test.json").read_text(encoding="utf8"))

# the exact read-only permissions BACKEND_UPGRADE.md 0.1 asks for
PERMISSIONS = [
    "products.product.view", "products.category.view", "branches.branch.view",
    "warehouses.warehouse.view", "business.business.view", "settings.setting.view",
]
# rail → the backend's own preset category
CATEGORY = {
    "jacket": "jackets-blazers", "bomber": "jackets-blazers", "blazer": "jackets-blazers", "overcoat": "jackets-blazers",
    "tee": "tshirts-polos", "shirt": "mens-shirts", "overshirt": "mens-shirts", "henley": "mens-shirts",
    "jeans": "mens-bottoms", "trousers": "mens-bottoms", "trouser": "mens-bottoms",
    "dress": "party-dresses", "playsuit": "party-dresses",
}
# the backend has these two presets already; the site stands what is in them on the table (ADR 0030)
STANDING = {"sports-shoes": "footwear", "bags-and-accessories": "fashion-accessories"}


def user(email, password):
    u = User.objects.create(email=email, first_name="Sandbox", last_name="User", status=UserStatus.ACTIVE, email_verified_at=timezone.now())
    u.set_password(password)
    u.save(update_fields=["password"])
    return u


owner = user("owner@closet-nepal.test", os.environ["SANDBOX_OWNER_PASSWORD"])
tenant = TenantService.create_tenant(name=world["brand"]["name"], owner=owner, currency="NPR", country="NP", timezone="Asia/Kathmandu")
business = BusinessProfileService.create_profile(tenant=tenant)
update_business_profile(tenant=tenant, business=business, actor=owner, fields={
    "legal_name": world["legal"]["name"], "tax_number": world["legal"]["pan"], "email": world["contact"]["email"],
    "display_name": world["brand"]["name"], "support_email": world["contact"]["email"],
})
update_ecommerce_settings(business=business, fields={"enabled": True, "auto_publish_products": False, "require_publish_approval": True})
update_tax_settings(tenant=tenant, business=business, actor=owner, fields={"tax_enabled": True, "prices_include_tax": True})

# two warehouses: the shop floor sells online; the stock room must never leak into the site's numbers
shop = None
for loc in world["locations"]:
    b = BranchService.create_branch(business=business, name=loc["name"], code=loc["code"], address_line_1=loc["street"], city=loc["city"],
                                    latitude=Decimal("27.677200"), longitude=Decimal("85.310900"), make_default=shop is None)
    shop = shop or WarehouseService.create_warehouse(business=business, name="Shop floor", branch=b, make_default=True)
backroom = WarehouseService.create_warehouse(business=business, name="Back room")

zones = [{"code": z["code"], "label": z["label"], "label_ne": z["labelNe"], "short": z["short"], "fee": z["fee"], "eta": z["eta"], "cod": z["cod"],
          "by_area": z.get("byArea", False), "districts": z.get("districts", [])}
         for z in world["delivery"]["zones"]]
tenant.settings = {**(tenant.settings or {}), "fashion_space": {
    "archetype": world["archetype"], "tokens": world["tokens"], "story": world["story"], "scene": {"dressing": world["scene"]["dressing"]},
    "since": world["since"], "brand": {"name_ne": world["brand"]["nameNe"]},
    "contact": {"whatsapp": world["contact"]["whatsapp"], "order_channel": "whatsapp"}, "hero_piece": world["heroPiece"],
    "locations": {loc["code"]: {"frontage": loc["frontage"], "landmark": loc["landmark"]} for loc in world["locations"]},
    "hours": world["hours"], "delivery": {"zones": zones},
    "policy": {"return_days": world["policy"]["returnDays"], "complaints_phone": world["policy"]["complaintsPhone"]},
}}
tenant.save(update_fields=["settings"])

bot_password = os.environ["SANDBOX_BOT_PASSWORD"]
bot = user("storefront-bot@closet-nepal.test", bot_password)
membership = TenantService.add_member(tenant=tenant, user=bot)
role = RoleService.create_custom_role(tenant=tenant, name="Storefront (read only)", permission_codes=PERMISSIONS)
TenantMembershipRole.objects.create(membership=membership, role=role)
# the owner's real role, so tests can change prices and stock the way an owner does
TenantMembershipRole.objects.create(membership=owner.tenant_memberships.get(tenant=tenant), role=Role.objects.get(tenant=None, code=STORE_OWNER_ROLE_CODE))

CategoryService.seed_clothing_presets(tenant=tenant)
CategoryService.create_category(tenant=tenant, name="Hoodies & Knits", parent=Category.objects.get(tenant=tenant, slug="mens-wear"), sort_order=24)
AttributeService.seed_retail_presets(tenant=tenant)
AttributeService.seed_clothing_specs(tenant=tenant)
size = AttributeDefinition.objects.get(tenant=tenant, code="size")
color = AttributeDefinition.objects.get(tenant=tenant, code="color")


def option(attribute, code, value):
    found = attribute.options.filter(code__iexact=code).first() or attribute.options.filter(value__iexact=value).first()
    return found or AttributeOptionService.create_option(attribute=attribute, value=value, code=code, sort_order=90)


def category_for(p):
    name, shelf = p["name"], STANDING.get((p.get("collection") or {}).get("slug"))
    slug = shelf or next((s for word, s in CATEGORY.items() if word in name.lower().split() or name.lower().endswith(word)), "hoodies-knits")
    return Category.objects.get(tenant=tenant, slug=slug)


def upload(product, url, alt, order):
    p = REPO / "public" / url.lstrip("/")
    f = SimpleUploadedFile(p.name, p.read_bytes(), content_type="image/webp")
    ProductService.add_image_file(product=product, uploaded_by=owner, uploaded_file=f, alt_text=alt, sort_order=order)


# a cut-out uploaded alone, as most owners will: the site makes its soft shadow
NO_SHADOW = {"flannel-check-jacket", "loopback-hoodie"}


def create(p, *, published=True, tax_inclusive=True, media=True, variants=True, name=None):
    n = p["notes"]
    fabric, fit = n.get("fabric") or {}, n.get("fit") or {}
    product = ProductService.create_product(
        tenant=tenant, name=name or p["name"], sku=p["slug"].upper()[:40], slug=p["slug"], category=category_for(p),
        short_description=n.get("plinth") or "", cost_price=Decimal(p["price"]) / 2, selling_price=Decimal(p["price"]),
        compare_at_price=Decimal(p["compareAt"]) if p["compareAt"] else None, tax_inclusive=tax_inclusive, status="active",
        metadata={"storefront": {
            "published": published, "approved": published, "name_ne": p["nameNe"], "care_note": n.get("care"),
            "fabric": {"composition": fabric.get("composition"), "gsm": fabric.get("gsm"), "origin": fabric.get("origin")},
            "fit": {"profile": fit.get("profile"), "size_tip_out": fit.get("sizeTipOut"), "model_note": fit.get("modelNote"), "chart": fit.get("chart")},
        }},
    )
    if media:
        for i, img in enumerate(p["images"]):
            if img["url"] != (p["cutout"] or {}).get("url"):
                upload(product, img["url"], img["alt"], i)
        if p["cutout"]:
            upload(product, p["cutout"]["url"], f"cutout: {p['cutout']['alt']}", 50)
            if p["cutout"].get("shadow") and p["slug"] not in NO_SHADOW:
                upload(product, p["cutout"]["shadow"], "cutout-shadow:", 51)
            if p["cutout"].get("back"):
                upload(product, p["cutout"]["back"], "cutout-back:", 52)
    hexes = {c["code"]: c for c in p["colours"]}
    for v in p["variants"] if variants else []:
        c = hexes[v["colour"]]
        label = next((s["label"] for s in p["sizes"] if s["code"] == v["size"]), v["size"])
        variant = ProductVariantService.create_variant(
            product=product, sku=v["sku"], status="active",
            selling_price=None if v["price"] == p["price"] else Decimal(v["price"]),
            attribute_pairs=[(size, option(size, v["size"], label)), (color, option(color, v["colour"], c["name"]))],
            metadata={"storefront": {"color_hex": c["hex"]}},
        )
        qty = cat["stock"].get(v["id"], 0)
        # some of what's on the shelf is reserved, so on-hand ≠ available: only available may be sold
        create_opening_stock(warehouse=shop, variant=variant, quantity=Decimal(qty + 2), performed_by=owner)
        reserve_stock(tenant=tenant, warehouse=shop, variant=variant, quantity=Decimal(2), reserved_by=owner)
        create_opening_stock(warehouse=backroom, variant=variant, quantity=Decimal(40), performed_by=owner)
    return product


for p in cat["pieces"]:
    create(p)

# what an owner gets wrong: each must stay off the site, with a reason in the health report
base = {**next(p for p in cat["pieces"] if p["slug"] == "boxy-tee"), "images": [], "cutout": None, "nameNe": None}


def wrong(slug, name, **kw):
    q = {**base, "slug": slug, "name": name, "variants": [{**v, "id": f"{slug}-{i}", "sku": f"{slug}-{i}"} for i, v in enumerate(base["variants"])]}
    return create(q, media=False, name=name, **kw)


wrong("unpublished-tee", "Unpublished tee", published=False)
wrong("no-vat-tee", "Tee priced without VAT", tax_inclusive=False)
wrong("sizeless-tee", "Tee with no sizes set up", variants=False)

# an owner who only fills in the ERP's own product form: no kind, no storefront notes, a name that says nothing
rani = ProductService.create_product(
    tenant=tenant, name="Rani pink", sku="RANI-PINK", slug="rani-pink", category=Category.objects.get(tenant=tenant, slug="kurtis-coord-sets"),
    short_description="Block printed by hand in Bagru.", description="<p>Falls below the knee.</p><p>Side slits &amp; pockets.</p>",
    cost_price=Decimal(1000), selling_price=Decimal("3450.50"), tax_inclusive=True, status="active",
    attributes=[{"attribute": AttributeDefinition.objects.get(tenant=tenant, code="fabric"), "value": "Cotton"},
                {"attribute": AttributeDefinition.objects.get(tenant=tenant, code="fit"), "value": "Regular Fit"}],
    metadata={"storefront": {"published": True, "approved": True}},
)
for code, label in (("xl", "XL"), ("s", "S"), ("m", "M")):
    v = ProductVariantService.create_variant(product=rani, sku=f"RANI-{label}", status="active", attribute_pairs=[(size, option(size, code, label))])
    create_opening_stock(warehouse=shop, variant=v, quantity=Decimal(5), performed_by=owner)

credential, secret = create_store_credential(store=create_store(business=business, name=world["brand"]["name"], domain=world["host"]))

ShopCourier.objects.create(tenant=tenant, courier="pickndrop", is_active=True, pickup_address="Closet Nepal, Jhamsikhel Road")

# whoever runs the platform, and a second, empty shop for them to tell apart from the first
User.objects.filter(pk=user("platform@sandbox.test", os.environ["SANDBOX_OWNER_PASSWORD"]).pk).update(is_superuser=True)
other = TenantService.create_tenant(name="Empty Shop", owner=user("owner@empty.test", os.environ["SANDBOX_OWNER_PASSWORD"]), currency="NPR", country="NP", timezone="Asia/Kathmandu")
BusinessProfileService.create_profile(tenant=other)

SiteRefresh.objects.all().delete()  # nobody has seen a page yet

print("SANDBOX " + json.dumps({
    "tenant": str(tenant.public_id), "email": bot.email, "products": len(cat["pieces"]) + 4,
    "host": world["host"], "key": f"{credential.key_id}:{secret}",
}))
sys.exit(0)
