"""
Cut-outs of things that stand (ADR 0030): shoes, sandals, slippers, bags, hats, belts.
Real photographs, cut out and put on one frame by code (law 7), like hang.py for
the clothes. Nothing is generated or repainted.

The standing frame is 1200x1200 with the table at y = 1104: whatever touches the
table touches that line, centred on x = 600. A piece fills it as far as it can.

Writes public/assets/samples/stand/<slug>.webp, <slug>-600.webp and a tiny
<slug>-shadow.webp (its shape only; drawn large, it is soft), and their
CREDITS.json entries.

    python scripts/samples/stand.py <rawDir> [slug ...]

rawDir holds the originals (git-ignored; standing.json names each source).
Needs python with rembg, pymatting, opencv, pillow, numpy (developer machine only).
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from PIL import Image, ImageDraw
from pymatting import estimate_foreground_ml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SAMPLES = os.path.join(HERE, "..", "..", "public", "assets", "samples")
OUT = os.path.join(SAMPLES, "stand")
SPEC = json.load(open(os.path.join(HERE, "standing.json"), encoding="utf8"))
SIZE, FLOOR, WIDE, TALL = 1200, 1104, 1120, 1040


def pieces_of(a, least=0.04):
    """Every part big enough to be a shoe of its own; crumbs of background go."""
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.5).astype(np.uint8))
    big = st[1:, 4].max() if n > 1 else 0
    keep = np.isin(lab, [i for i in range(1, n) if st[i, 4] >= least * big]).astype(np.uint8)
    return a * cv2.dilate(keep, np.ones((7, 7)))


def frame(s, cache):
    """One cropped photo on the standing frame. `s` as in standing.json."""
    im = Image.open(os.path.join(cache, s["file"] + ".png")).convert("RGBA")
    if s.get("rot"):
        im = im.rotate(s["rot"], Image.BICUBIC, expand=True)
    px = np.array(im).astype(np.float32) / 255
    rgb, a = px[..., :3], px[..., 3]

    def poly(points):
        m = Image.new("L", im.size, 0)
        ImageDraw.Draw(m).polygon([(x * im.width, y * im.height) for x, y in points], fill=255)
        return np.array(m).astype(np.float32) / 255

    if s.get("keep"):
        a = a * poly(s["keep"])
    for p in s.get("erase", []):
        a = a * (1 - poly(p))
    for p in s.get("fill", []):
        a = np.maximum(a, cv2.GaussianBlur(poly(p), (0, 0), 2))
    a = pieces_of(np.clip((a - 0.18) / 0.72, 0, 1))
    if s.get("trim"):  # a rim of the old white background
        a = cv2.GaussianBlur(cv2.erode(a, np.ones((s["trim"], s["trim"]))), (0, 0), 0.8)
    F = estimate_foreground_ml(rgb.astype(np.float64), a.astype(np.float64)).astype(np.float32)
    ys, xs = np.where(a > 0.5)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    k = min(s.get("w", WIDE) / (x1 - x0), TALL / (y1 - y0))
    move = np.float32([[k, 0, SIZE / 2 - (x0 + x1) / 2 * k], [0, k, FLOOR - y1 * k]])
    P = np.dstack([F * a[..., None], a]).astype(np.float32)
    if k < 1:
        P = cv2.resize(P, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        move[0, 0] = move[1, 1] = 1
    P = np.clip(cv2.warpAffine(P, move, (SIZE, SIZE), flags=cv2.INTER_LINEAR if k < 1 else cv2.INTER_CUBIC), 0, 1)
    for lx0, ly0, lx1, ly1 in s.get("label", []):  # a readable brand, blurred (frame px)
        m = np.zeros((SIZE, SIZE), np.float32)
        m[ly0:ly1, lx0:lx1] = 1
        m = cv2.GaussianBlur(m, (0, 0), 3)[..., None]
        P = P * (1 - m) + cv2.GaussianBlur(P, (0, 0), 5) * m
    al = P[..., 3:]
    return Image.fromarray((np.clip(np.dstack([np.where(al > 0, P[..., :3] / np.maximum(al, 1e-4), 0), al]), 0, 1) * 255 + 0.5).astype(np.uint8))


def place(job):
    slug, cache = job
    s = SPEC["pieces"][slug]
    img = frame(s, cache)
    big = os.path.join(OUT, slug + ".webp")
    for q in (84, 76, 68, 60):  # canvas and felt are all grain: a little less of it, never a heavy page
        img.save(big, quality=q, alpha_quality=90, method=6)
        if os.path.getsize(big) < 250_000:
            break
    img.resize((600, 600), Image.LANCZOS).save(os.path.join(OUT, slug + "-600.webp"), quality=82, alpha_quality=88, method=6)
    tiny = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    tiny.putalpha(img.getchannel("A").resize((48, 48), Image.BOX))
    tiny.save(os.path.join(OUT, slug + "-shadow.webp"), quality=50, alpha_quality=80, method=6)
    c = s["credit"]
    return slug, {
        "file": f"/assets/samples/stand/{slug}.webp", "small": f"/assets/samples/stand/{slug}-600.webp", "shadow": f"/assets/samples/stand/{slug}-shadow.webp", "w": SIZE, "h": SIZE,
        "bytes": os.path.getsize(big), "cutout": True, "category": s["category"], "store": "table",
        **{k: c[k] for k in ("source", "id", "page", "author", "authorUrl", "licence", "licenceUrl")}, "downloaded": SPEC["downloaded"],
    }


if __name__ == "__main__":
    raw = sys.argv[1]
    slugs = sys.argv[2:] or list(SPEC["pieces"])
    cache = os.path.join(raw, "crops")
    os.makedirs(cache, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    from hang import crop  # find it, crop tight, segment again
    crop([SPEC["pieces"][s]["file"] for s in slugs], raw, cache)
    with ProcessPoolExecutor(4) as pool:
        done = dict(pool.map(place, [(s, cache) for s in slugs]))
    path = os.path.join(SAMPLES, "CREDITS.json")
    credits = json.load(open(path, encoding="utf8"))
    credits["files"].update({f"stand/{k}": v for k, v in done.items()})
    json.dump(credits, open(path, "w", encoding="utf8"), indent=2, ensure_ascii=False)
    print(f"{len(done)} pieces, {sum(v['bytes'] for v in done.values()) // 1024} KB of cut-outs")
