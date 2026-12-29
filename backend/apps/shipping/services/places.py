"""
Where couriers deliver. Shoppers choose a district and then one of Pick &
Drop's own areas, so the branch and its price are known when they order. For
an order that came another way, or goes by another courier, `suggest` finds the
branches that may serve the address; staff, who have the shopper on the phone,
choose.
"""

import json
import re
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

from ..models import Courier, CourierBranch

# The same district under the names couriers use.
SAME = {
    "nawalpur": "nawalparasi east",
    "nawalparasi bardaghat susta east": "nawalparasi east",
    "parasi": "nawalparasi west",
    "nawalparasi bardaghat susta west": "nawalparasi west",
    "tanahun": "tanahu",
    "western rukum": "rukum west",
    "eastern rukum": "rukum east",
    "kavre": "kavrepalanchok",
    "kapilbastu": "kapilvastu",
    "chitawan": "chitwan",
    "tehrathum": "terhathum",
    "dhanusa": "dhanusha",
}
NOT_A_PLACE = re.compile(r"unknown|need to call", re.I)  # notes to their own staff, in their list of areas
FILLER = re.compile(r"\b(?:sub|metropolitan|metropolitian|rural|municipality|muncipality|city|area|chowk|tole|bazar|bazaar)\b")


def plain(text):
    return " ".join(re.sub(r"[^a-z0-9]+", " ", str(text or "").lower()).split())


def district_key(name):
    name = plain(name)
    return SAME.get(name, name)


def place_key(text):
    """"Lalitpur Metropolitan City" and "lalitpur" are one place."""
    return " ".join(FILLER.sub(" ", plain(re.sub(r"\(.*?\)", " ", str(text or "")))).split())


def _says(text, phrase):
    return len(phrase) >= 4 and f" {phrase} " in f" {text} "


def _score(branch, text, municipality):
    """(points, why). A named area beats a branch name beats a municipality."""
    for area in branch.areas:
        if _says(text, plain(area)) or _says(text, place_key(area)):
            return 5, f"covers {area.title()}"
    if _says(text, place_key(branch.name)):
        return 4, "named in the address"
    if municipality and municipality == place_key(branch.municipality):
        return 2, "same municipality"
    return 1, "same district"


def suggest(courier, address, limit=5):
    """Best first: [{"name", "why", "sure"}]. `sure` when one branch clearly fits best."""
    district = district_key(address.get("district"))
    if not district:
        return []
    text = plain(" ".join(str(address.get(k) or "") for k in ("area", "tole", "landmark", "address_line_1", "address_line_2")))
    municipality = place_key(address.get("municipality") or address.get("city"))
    rows = [b for b in CourierBranch.objects.filter(courier=courier, is_active=True) if district_key(b.district) == district]
    chosen = address.get("branch") if courier == Courier.PICKNDROP else None
    scored = sorted(
        ((9, "the shopper chose it", b) if b.name == chosen else (*_score(b, text, municipality), b) for b in rows), key=lambda s: (-s[0], s[2].name)
    )
    alone = len(scored) == 1 or (len(scored) > 1 and scored[0][0] > max(scored[1][0], 3))
    return [{"name": b.name, "why": why, "sure": alone and i == 0, "usual_fee": b.fee} for i, (_, why, b) in enumerate(scored[:limit])]


@lru_cache(maxsize=1)
def _file():
    """Pick & Drop's areas and prices as of 2026-12-28, and the point a map opens
    on for each. Made by scripts/places/build-areas.mjs in the website's repo."""
    return json.loads((Path(__file__).parent.parent / "data" / "pickndrop_areas.json").read_text(encoding="utf8"))


@lru_cache(maxsize=1)
def _by_name():
    return {b["name"]: b for b in _file()["branches"]}


@lru_cache(maxsize=1)
def _districts():
    return {district_key(name): name for name in _file()["districts"]}


def district_names():
    return list(_file()["districts"])


def known_fee(courier, branch):
    return _by_name().get(branch, {}).get("fee") if courier == Courier.PICKNDROP else None


def _title(text):
    return re.sub(r"[A-Za-z]+", lambda w: w.group().capitalize(), " ".join(str(text).split())).rstrip(".,-")


def _areas(branch):
    """{plain: label}. A branch that lists none is itself the one area."""
    return {plain(a): _title(a) for a in branch.areas if plain(a) and not NOT_A_PLACE.search(a)} or {plain(branch.name): _title(branch.name)}


def _rows():
    """Their list as last fetched. Before the first fetch, or without a key, the
    one we were given; it is old, so the worker replaces it as soon as it can."""
    rows = CourierBranch.objects.filter(courier=Courier.PICKNDROP, is_active=True)
    if not rows.exists():
        then = datetime(2026, 12, 28, tzinfo=timezone.utc)
        CourierBranch.objects.bulk_create(
            [
                CourierBranch(
                    courier=Courier.PICKNDROP, name=b["name"], district=b["district"], municipality=b["municipality"],
                    areas=[a[0] for a in b["areas"]], fee=b["fee"], synced_at=then,
                )
                for b in _file()["branches"]
            ],
            ignore_conflicts=True,
        )  # fmt: skip
    return rows.all()


def delivery_areas():
    """[{name, province, at, branches: [{name, label, town, fee, at, areas}]}], by name.
    An area is [label] or [label, latitude, longitude]."""
    found = {}
    for b in _rows():
        district = _districts().get(district_key(b.district))
        if district is None:
            continue
        known = _by_name().get(b.name, {})
        points = {plain(a[0]): a[1:] for a in known.get("areas", [])}
        found.setdefault(district, []).append(
            {
                "name": b.name,
                "label": _title(b.name),
                "town": known.get("municipality") or _title(b.municipality),
                "fee": b.fee,
                "at": known.get("at"),
                "areas": sorted([label, *points.get(key, [])] for key, label in _areas(b).items()),
            }
        )
    facts = _file()["districts"]
    return [{"name": d, **facts[d], "branches": sorted(found[d], key=lambda b: b["label"])} for d in sorted(found)]


def find_branch(name):
    """(branch, district, province), or None when nobody delivers there."""
    row = _rows().filter(name=name).first() if name else None
    district = _districts().get(district_key(row.district)) if row else None
    return (row, district, _file()["districts"][district]["province"]) if district else None


def area_label(branch, area):
    """The area in the spelling shoppers see, or None when this branch doesn't cover it."""
    return _areas(branch).get(plain(area))
