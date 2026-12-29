"""
Products as the website shows them (the site's `PieceDTO`, `CollectionDTO`,
`StockDTO`). Every field is named here on purpose: cost, on-hand, reserved
and warehouse names have no way out.
"""

import re
from functools import cmp_to_key

from django.db.models import Prefetch
from django.utils import timezone

from apps.inventory.models import InventoryBalance
from apps.products.models import Category, ImageRole, Product, ProductStatus, ProductVariant

from ..meta import HEX, SLUG, as_dict, media_url, money, plain_text, storefront_meta

AVAILABLE_CAP = 10
LOW_STOCK_AT = 3

COLOUR_CODES = {"color", "colour"}
LETTERS = ["xxs", "xs", "s", "m", "l", "xl", "xxl", "2xl", "xxxl", "3xl", "4xl", "5xl"]
NUMBER = re.compile(r"\s*\d+(?:[.,]5)?\s*")
CAPTION = re.compile(r"^(cutout(?:-[a-z]+)?|detail):\s*", re.I)
CAPTION_FOR_ROLE = {
    ImageRole.FRONT: "cutout",
    ImageRole.BACK: "cutout-back",
    ImageRole.SHADOW: "cutout-shadow",
    ImageRole.DETAIL: "detail",
}


def stock_of(quantity):
    n = max(0, int(quantity))
    status = "out_of_stock" if n <= 0 else "low_stock" if n <= LOW_STOCK_AT else "in_stock"
    return {"available": min(n, AVAILABLE_CAP), "status": status}


# -- what may be shown --------------------------------------------------------


def hidden_reason(product, meta, shop, has_variants=True):
    """Why a product stays off the website, in words an owner can act on; None when it may show."""
    if product.status != ProductStatus.ACTIVE:
        return "Its status is not Active."
    if not shop.ecommerce.auto_publish_products:
        if not meta["published"]:
            return "\"Show on the website\" is switched off."
        if shop.ecommerce.require_publish_approval and not meta["approved"]:
            return "Somebody still has to approve it."
    if shop.tax.tax_enabled and not product.tax_inclusive:
        return "Its price does not include VAT."
    if money(product.selling_price) is None:
        return "Its price has less than one paisa in it."
    if not SLUG.fullmatch(product.slug):
        return "Its web address has letters the website cannot use."
    if not has_variants:
        return "It has no sizes yet."
    return None


def _products(shop):
    return Product.objects.filter(tenant=shop.tenant, status=ProductStatus.ACTIVE).prefetch_related(
        "images__file", Prefetch("variants", queryset=ProductVariant.objects.only("id", "product_id"), to_attr="any_variants")
    )


def _sorted_out(shop, products):
    """(visible [(product, meta)], hidden [{id, slug, name, reason}])"""
    visible, hidden = [], []
    for product in products:
        meta = storefront_meta(product.metadata)
        reason = hidden_reason(product, meta, shop, has_variants=bool(product.any_variants))
        if reason:
            hidden.append({"id": str(product.public_id), "slug": product.slug, "name": product.name, "reason": reason})
        else:
            visible.append((product, meta))
    return visible, hidden


def _active_categories(shop):
    return list(Category.objects.filter(tenant=shop.tenant, is_active=True))


def _with_children(categories, root_id):
    ids = {root_id}
    grew = True
    while grew:
        more = {c.id for c in categories if c.parent_id in ids and c.id not in ids}
        ids |= more
        grew = bool(more)
    return ids


# -- photos -------------------------------------------------------------------


def photos_of(product, meta):
    """Sorts a product's photos by role; a photo without one is read by its caption."""
    images, details = [], []
    cutout = back = shadow = None
    for row in sorted(product.images.all(), key=lambda i: (not i.is_primary, i.sort_order, i.id)):
        url = media_url(row.resolved_url)
        if not url:
            continue
        tag = CAPTION.match(row.alt_text)
        alt = (row.alt_text[tag.end() :] if tag else row.alt_text).strip() or product.name
        kind = CAPTION_FOR_ROLE.get(row.role) or (tag.group(1).lower() if tag else "")
        base = {"url": url, "alt": alt, "w": None, "h": None}
        if kind == "cutout":
            cutout = cutout or {**base, "role": "cutout"}
        elif kind == "cutout-shadow":
            shadow = shadow or url
        elif kind == "cutout-back":
            back = back or url
        elif kind.startswith("cutout-"):
            continue
        elif kind == "detail":
            details.append({**base, "role": "detail", "caption": alt})
        else:
            images.append({**base, "role": "other" if images else "front"})

    if meta["cutout"] or cutout:
        cutout = {
            **(cutout or {"alt": product.name, "w": None, "h": None, "role": "cutout"}),
            "url": meta["cutout"] or cutout["url"],
            "shadow": meta["cutout_shadow"] or shadow,
            "back": back,
            "lightSide": meta["light_side"],
            "hookTipY": meta["hook_tip_y"],
            "aspect": None,
        }
    return images, details, cutout


# -- sizes, colours, stock ----------------------------------------------------


def _rank(label):
    label = label.strip().lower()
    return LETTERS.index(label) if label in LETTERS else -1


def _natural(label):
    return [(0, float(p), "") if p[0].isdigit() else (1, 0.0, p) for p in re.findall(r"\d+(?:\.\d+)?|\D+", label.replace(",", ".").lower())]


def _compare_sizes(a, b):
    if _rank(a) >= 0 and _rank(b) >= 0:
        return _rank(a) - _rank(b)
    a, b = _natural(a), _natural(b)
    return (a > b) - (a < b)


def active_variants(product):
    return [
        v
        for v in product.variants.filter(status=ProductStatus.ACTIVE)
        .prefetch_related("attribute_values__attribute", "attribute_values__option")
        .order_by("sku")
        if money(v.effective_selling_price) is not None
    ]


def axes_of(variant):
    """The size and colour options of a variant (either may be None)."""
    size = colour = None
    for value in variant.attribute_values.all():
        code = value.attribute.code.lower()
        if code == "size":
            size = size or value.option
        elif code in COLOUR_CODES:
            colour = colour or value.option
    return size, colour


def available_by_variant(shop, variant_ids):
    rows = InventoryBalance.objects.filter(warehouse=shop.warehouse, item__variant_id__in=variant_ids, is_active=True).select_related("item")
    return {row.item.variant_id: row.available_quantity for row in rows}


def _compare_at(price, compare):
    compare = money(compare)
    return compare if compare is not None and float(compare) > float(price) else None


def _variants_of(product, shop):
    rows = active_variants(product)
    available = available_by_variant(shop, [v.id for v in rows])
    sizes, colours, variants = {}, {}, []
    for v in rows:
        size, colour = axes_of(v)
        if size:
            sizes[size.code] = size
        if colour:
            option = colours.setdefault(colour.code, {"code": colour.code, "name": colour.value, "hex": None})
            dye = as_dict(as_dict(v.metadata).get("storefront")).get("color_hex")
            if option["hex"] is None and isinstance(dye, str) and HEX.fullmatch(dye):
                option["hex"] = dye.lower()
        price = money(v.effective_selling_price)
        variants.append(
            {
                "id": str(v.public_id),
                "sku": v.sku,
                "size": size.code if size else None,
                "colour": colour.code if colour else None,
                "price": price,
                "compareAt": _compare_at(price, v.effective_compare_at_price),
                **stock_of(available.get(v.id, 0)),
            }
        )

    # Smallest first. S M L and shoe sizes have one order whatever the ERP says;
    # anything else ("Petite", "6-12 months") keeps the owner's own.
    options = list(sizes.values())
    known = all(NUMBER.fullmatch(o.value) for o in options) or all(_rank(o.value) >= 0 for o in options)

    def compare(a, b):
        return (0 if known else a.sort_order - b.sort_order) or _compare_sizes(a.value, b.value)

    options.sort(key=cmp_to_key(compare))
    place = {o.code: i for i, o in enumerate(options)}
    variants.sort(key=lambda v: place.get(v["size"], 0))
    return variants, [{"code": o.code, "label": o.value} for o in options], list(colours.values())


# -- the answers --------------------------------------------------------------


def _summary(product, meta):
    images, _, cutout = photos_of(product, meta)
    price = money(product.selling_price)
    return {
        "id": str(product.public_id),
        "slug": product.slug,
        "name": product.name,
        "nameNe": meta["name_ne"],
        "kind": meta["kind"],
        "price": price,
        "compareAt": _compare_at(price, product.compare_at_price),
        "image": images[0] if images else None,
        "cutout": cutout,
    }


def list_pieces(shop):
    visible, _ = _sorted_out(shop, _products(shop))
    names = {c.id: c.name for c in _active_categories(shop)}
    return [{**_summary(p, m), "category": names.get(p.category_id)} for p, m in visible]


def list_collections(shop):
    visible, _ = _sorted_out(shop, _products(shop))
    categories = _active_categories(shop)
    out = []
    for c in categories:
        ids = _with_children(categories, c.id)
        count = sum(p.category_id in ids for p, _ in visible)
        if count:
            out.append({"slug": c.slug, "name": c.name, "nameNe": None, "count": count})
    return out


def get_collection(shop, slug):
    categories = _active_categories(shop)
    category = next((c for c in categories if c.slug == slug), None)
    if category is None:
        return None
    visible, _ = _sorted_out(shop, _products(shop).filter(category_id__in=_with_children(categories, category.id)))
    return {
        "slug": category.slug,
        "name": category.name,
        "nameNe": None,
        "description": category.description or None,
        "image": None,
        "pieces": [_summary(p, m) for p, m in visible],
    }


def visible_product(shop, slug):
    visible, _ = _sorted_out(shop, _products(shop).filter(slug=slug))
    return visible[0] if visible else None


def _attribute_text(product, code):
    row = next((r for r in product.attribute_values.select_related("attribute") if r.attribute.code == code), None)
    return plain_text(row.display_value(), 200) if row else None


def get_piece(shop, slug):
    found = visible_product(shop, slug)
    if found is None:
        return None
    product, meta = found
    variants, sizes, colours = _variants_of(product, shop)
    if not variants:
        return None

    own_price = money(product.selling_price)
    price = own_price if any(v["price"] == own_price for v in variants) else min((v["price"] for v in variants), key=float)
    images, details, cutout = photos_of(product, meta)
    category = product.category if product.category_id and product.category.is_active else None
    composition = (meta["fabric"] or {}).get("composition") or _attribute_text(product, "fabric")
    profile = (meta["fit"] or {}).get("profile") or _attribute_text(product, "fit")

    return {
        "id": str(product.public_id),
        "slug": product.slug,
        "name": product.name,
        "nameNe": meta["name_ne"],
        "kind": meta["kind"],
        "collection": {"slug": category.slug, "name": category.name} if category else None,
        "price": price,
        "compareAt": _compare_at(price, product.compare_at_price),
        "taxInclusive": True,
        "images": images,
        "cutout": cutout,
        "details": details,
        "sizes": sizes,
        "colours": colours,
        "variants": variants,
        "preorder": meta["preorder"],
        "notes": {
            "plinth": meta["plinth"] or plain_text(product.short_description, 600),
            "about": plain_text(product.description, 3000),
            "care": meta["care"],
            "fabric": {"gsm": None, "origin": None, **(meta["fabric"] or {}), "composition": composition}
            if composition or meta["fabric"]
            else None,
            "fit": {"modelNote": None, "sizeTipOut": None, "chart": None, **(meta["fit"] or {}), "profile": profile}
            if profile or meta["fit"]
            else None,
        },
        "media": meta["media"],
        "seo": {
            **meta["seo"],
            "description": meta["seo"]["description"] or plain_text(product.short_description or product.description, 160),
        },
    }


def get_stock(shop, slugs):
    """Live stock for a few products at once: {slug: StockDTO}. Hidden or unknown ones are left out."""
    visible, _ = _sorted_out(shop, _products(shop).filter(slug__in=slugs))
    as_of = timezone.now().isoformat()
    variants = {p.slug: active_variants(p) for p, _ in visible}
    available = available_by_variant(shop, [v.id for rows in variants.values() for v in rows])
    return {
        slug: {
            "asOf": as_of,
            "variants": {
                str(v.public_id): {**stock_of(available.get(v.id, 0)), "price": money(v.effective_selling_price)} for v in rows
            },
        }
        for slug, rows in variants.items()
    }


def health(shop):
    """For the owner: which products are off the website, and why."""
    return {"hidden": _sorted_out(shop, _products(shop))[1], "warnings": []}
