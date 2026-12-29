"""
Reads the JSON owners edit (`metadata.storefront` on a product) and the small
text and money conversions around it. A bad optional field becomes None and
the product still shows; publishing needs a literal `true`.

Mirrors the site's own rules (src/lib/backend/erp/{meta,map}.js), so a shop
looks the same whichever driver it runs on.
"""

import html
import math
import posixpath
import re
from decimal import Decimal, InvalidOperation
from urllib.parse import urlsplit

from django.conf import settings

MAX_TEXT = 600
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,119}")
HEX = re.compile(r"#[0-9a-fA-F]{6}")


def as_dict(value):
    return value if isinstance(value, dict) else {}


def money(value):
    """Two decimal places, or None when that would change the amount."""
    if value is None:
        return None
    try:
        amount = Decimal(value)
        rounded = amount.quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        return None
    return str(rounded) if rounded == amount and amount >= 0 else None


def text(value, limit=MAX_TEXT):
    if not isinstance(value, str) or len(value) > limit:
        return None
    return value.strip() or None


def plain_text(value, limit):
    """Owner text without tags, cut at a word."""
    if not isinstance(value, str):
        return None
    value = re.sub(r"<(script|style)\b.*?</\1>", "", value, flags=re.I | re.S)
    value = re.sub(r"<\s*(?:br|/p|/li|/div)[^>]*>", "\n", value, flags=re.I)
    value = re.sub(r"<[^>]*>", "", value)
    value = html.unescape(value)
    value = re.sub(r"[^\S\n]+", " ", value)
    value = re.sub(r"\s*\n\s*", "\n", value).strip()
    if len(value) <= limit:
        return value or None
    return re.sub(r"\s+\S*$", "", value[:limit]) + "…"


def media_url(url):
    """A path under /media/, which the site serves from its own address.
    Anything hosted elsewhere is dropped."""
    if not isinstance(url, str) or not url:
        return None
    parts = urlsplit(url)
    if (parts.scheme or parts.netloc) and f"{parts.scheme}://{parts.netloc}" != settings.STOREFRONT_MEDIA_ORIGIN:
        return None
    path = posixpath.normpath(parts.path)
    return path if path.startswith("/media/") else None


def storefront_meta(metadata):
    sf = as_dict(as_dict(metadata).get("storefront"))
    fabric, fit, media, seo = (as_dict(sf.get(k)) for k in ("fabric", "fit", "media", "seo"))

    gsm = fabric.get("gsm")
    if isinstance(gsm, bool) or not isinstance(gsm, int) or not 0 < gsm < 2000:
        gsm = None

    chart = as_dict(fit.get("chart"))
    rows = chart.get("rows")
    chart_ok = (
        chart.get("unit") in ("cm", "in")
        and isinstance(rows, list)
        and len(rows) <= 20
        and all(isinstance(r, dict) and all(isinstance(v, (str, int, float)) for v in r.values()) for r in rows)
    )

    hook = media.get("hook_tip_y")
    if isinstance(hook, bool) or not isinstance(hook, (int, float)) or not math.isfinite(hook) or not 0 <= hook <= 0.2:
        hook = None

    keywords = seo.get("keywords_ne")
    return {
        "published": sf.get("published") is True,
        "approved": sf.get("approved") is True,
        "preorder": sf.get("allow_preorder") is True,
        "name_ne": text(sf.get("name_ne")),
        "kind": text(sf.get("kind"), 40),
        "plinth": text(sf.get("plinth_note")),
        "care": text(sf.get("care_note")),
        "fabric": {"composition": text(fabric.get("composition")), "gsm": gsm, "origin": text(fabric.get("origin"))}
        if isinstance(sf.get("fabric"), dict)
        else None,
        "fit": {
            "profile": text(fit.get("profile")),
            "modelNote": text(fit.get("model_note")),
            "sizeTipOut": text(fit.get("size_tip_out")),
            "chart": {"unit": chart["unit"], "rows": rows} if chart_ok else None,
        }
        if isinstance(sf.get("fit"), dict)
        else None,
        "cutout": media_url(media.get("cutout_url")),
        "cutout_shadow": media_url(media.get("cutout_shadow_url")),
        "media": {
            "turntableUrl": media_url(media.get("turntable_url")),
            "reelHlsUrl": media_url(media.get("reel_hls_url")),
            "clipUrl": media_url(media.get("clip_url")),
        },
        "light_side": media.get("light_side") if media.get("light_side") in ("left", "right") else None,
        "hook_tip_y": hook,
        "seo": {
            "title": text(seo.get("title")),
            "description": text(seo.get("description")),
            "keywordsNe": [k for k in keywords if isinstance(k, str)][:12] if isinstance(keywords, list) else [],
        },
    }
