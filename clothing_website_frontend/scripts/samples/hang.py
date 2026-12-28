"""
Garment cut-outs for the rail (ADR 0024): real photographs, cut out and put on
one frame by code (law 7). Nothing is generated or repainted.

For each piece in hanging.json: find the garment (rembg, isnet-general-use),
crop tight, segment again at that size, mask what isn't the garment (stands,
hands), clean the old background out of the edge pixels, swap the photo's own
hook for one steel hook that is the same on every piece (they all hang on one
bar), and place it on 1200x1500 with the bar at (600, 90).

Writes public/assets/samples/hang/<slug>.webp (1200 wide), <slug>-600.webp and
<slug>-shadow.webp (the CSS rail's; the 3D one casts its own), <slug>-back.webp for a piece
that was photographed from behind too, and their CREDITS.json entries.

    python scripts/samples/hang.py <rawDir> [slug ...]

rawDir holds the originals: reports/raw/hang (git-ignored; hanging.json names each source).
The cutting itself (crop, frame, save) is shared with the store's own photos: scripts/photos/own.py.
Needs python with rembg, pymatting, opencv, pillow, numpy (developer machine only).
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from PIL import Image, ImageDraw
from pymatting import estimate_foreground_ml

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = os.path.join(HERE, "..", "..", "public", "assets", "samples")
OUT = os.path.join(SAMPLES, "hang")
SPEC = json.load(open(os.path.join(HERE, "hanging.json"), encoding="utf8"))
RAW = sys.argv[1] if len(sys.argv) > 1 else "."
CACHE = os.path.join(RAW, "crops")
W, H, NECK = 1200, 1500, 215
WOOD, CLIP = "_hanger", "p_2799490"  # the photographed hangers lent to pieces shot without one


def raw_path(name, raw=RAW):
    for ext in (".jpg", ".png", ".jpeg", ".webp"):
        p = os.path.join(raw, name + ext)
        if os.path.exists(p):
            return p
    raise SystemExit(f"{name}: not in {raw}")


def crop(names, raw=RAW, cache=CACHE):
    """Pass 1 and 2: find the garment, crop tight, segment the crop."""
    from rembg import new_session
    session = new_session("isnet-general-use")
    mask = lambda im: np.array(session.predict(im)[0].resize(im.size, Image.LANCZOS)).astype(np.float32) / 255
    for name in names:
        out = os.path.join(cache, name + ".png")
        if os.path.exists(out):
            continue
        im = Image.open(raw_path(name, raw))
        if im.mode == "RGBA" and im.getextrema()[3][0] == 0:
            a, rgb = np.array(im)[..., 3].astype(np.float32) / 255, im.convert("RGB")
        else:
            rgb = im.convert("RGB")
            _, _, st, _ = cv2.connectedComponentsWithStats((mask(rgb) > 0.5).astype(np.uint8))
            x, y, w, h = st[1 + np.argmax(st[1:, 4]), :4]
            p = int(0.05 * max(w, h))
            rgb = rgb.crop((max(0, x - p), max(0, y - p), min(rgb.width, x + w + p), min(rgb.height, y + h + p)))
            a = mask(rgb)
        if a.shape[0] > 2000:
            rgb = rgb.resize((int(rgb.width * 2000 / a.shape[0]), 2000), Image.LANCZOS)
            a = cv2.resize(a, rgb.size, interpolation=cv2.INTER_AREA)
        Image.fromarray(np.dstack([np.array(rgb), (np.clip(a, 0, 1) * 255).astype(np.uint8)])).save(out, compress_level=1)


def biggest(a):
    _, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.5).astype(np.uint8))
    return a * cv2.dilate((lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8), np.ones((7, 7)))


def harden(a):
    return np.clip((a - 0.18) / 0.72, 0, 1)


def neck_of(a, frac=0.028):
    """The last row, going down, where only the hook is left: the hanger starts below it."""
    rows = (a > 0.5).sum(1)
    top = int(np.argmax(rows > 0))
    width = np.percentile(rows[rows > 0], 80)
    thin = [i for i in range(top, a.shape[0] // 2) if 0 < rows[i] < frac * width]
    y = max(thin) if thin else top
    return (y + 1 if thin else y), int(np.mean(np.where(a[y] > 0.5)[0]))


def lent(name, frac):
    im = np.array(Image.open(os.path.join(CACHE, name + ".png"))).astype(np.float32) / 255
    a = harden(im[..., 3])
    y, x = neck_of(a if name == WOOD else biggest(a), frac)
    a[:y] = 0
    return im[..., :3], a, x, y


def hook():
    """One steel hook: a 9 px wire, shaded as a round tube lit from the left. Premultiplied RGBA."""
    c, r, wire = np.array([600.0, 104.5]), 30.0, 4.6
    arc = [c + r * np.array([np.cos(t), -np.sin(t)]) for t in np.linspace(np.radians(205), np.radians(-28), 90)]
    a, b = arc[-1], np.array([600.0, 172.0])
    d0 = np.array([-np.sin(np.radians(28)), np.cos(np.radians(28))]) * 34
    curve = [(1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * (a + d0) + 3 * (1 - t) * t**2 * (b - [0, 30]) + t**3 * b for t in np.linspace(0, 1, 60)]
    path = np.array(arc + curve + [np.array([600.0, y]) for y in np.linspace(172, NECK + 9, 20)])
    ys, xs = np.mgrid[60 : NECK + 20 : 0.5, 550:650:0.5]
    best = np.full(xs.shape, 1e9)
    off = np.zeros(xs.shape)
    for p, q in zip(path[:-1], path[1:]):
        v = q - p
        L = max(np.hypot(*v), 1e-6)
        n = np.array([v[1], -v[0]]) / L
        u = np.clip(((xs - p[0]) * v[0] + (ys - p[1]) * v[1]) / L**2, 0, 1)
        dx, dy = xs - p[0] - u * v[0], ys - p[1] - u * v[1]
        d = np.hypot(dx, dy)
        near = d < best
        best = np.where(near, d, best)
        lit = (dx * -0.75 + dy * -0.66) / wire  # towards the light, across the wire
        off = np.where(near, lit, off)
    shade = 0.13 + 0.10 * np.clip(off, 0, 1) + 0.62 * np.exp(-(((off - 0.42) / 0.2) ** 2)) + 0.12 * np.exp(-(((off + 0.75) / 0.18) ** 2))
    al = np.clip(wire - best + 0.5, 0, 1)
    im = np.dstack([shade * al * k for k in (0.98, 0.99, 1.0)] + [al]).astype(np.float32)
    im = cv2.resize(im, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    out = np.zeros((H, W, 4), np.float32)
    out[60 : 60 + im.shape[0], 550 : 550 + im.shape[1]] = im
    return out


def frame(s, cache=CACHE):
    """One cropped photo on the shared 1200x1500 frame, its hook over the bar. `s` as in hanging.json."""
    im = Image.open(os.path.join(cache, s["file"] + ".png"))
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
    if s.get("fill"):
        a = np.maximum(a, cv2.GaussianBlur(poly(s["fill"]), (0, 0), 2.5))
    a = harden(a)
    ny, nx = (int(s["neck"][1] * im.height), int(s["neck"][0] * im.width)) if "neck" in s else neck_of(a if s.get("hang") else biggest(a))
    a[:ny] = 0
    a = biggest(a)
    ys, xs = np.where(a > 0.5)
    if s.get("hang") or s.get("clip"):
        nx = int((xs.min() + xs.max()) / 2)
    F = estimate_foreground_ml(rgb.astype(np.float64), a.astype(np.float64)).astype(np.float32)

    hanger = None
    top = NECK
    if s.get("hang") or s.get("clip"):
        hrgb, ha, hx, hy = lent(WOOD, 0.13) if s.get("hang") else lent(CLIP, 0.028)
        if s.get("clip"):
            ha[int(ha.shape[0] * 0.127):] = 0
        on = np.where(ha.max(0) > 0.5)[0]
        q = (0.62 * s["w"] if s.get("hang") else 1.05 * s["w"]) / (on.max() - on.min())
        top = NECK + (60 if s.get("hang") else int((ha.shape[0] * 0.127 - hy) * q) - 6)
        hanger = cv2.resize(np.dstack([hrgb * ha[..., None], ha]), None, fx=q, fy=q, interpolation=cv2.INTER_AREA)
        hanger = cv2.warpAffine(hanger, np.float32([[1, 0, 600 - hx * q], [0, 1, NECK - hy * q]]), (W, H))

    k = min(s["w"] / (xs.max() - xs.min()), (1478 - top) / (ys.max() - ny))
    P = np.dstack([F * a[..., None], a]).astype(np.float32)
    if k < 1:
        P = cv2.resize(P, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        P = cv2.warpAffine(P, np.float32([[1, 0, 600 - nx * k], [0, 1, top - ny * k]]), (W, H))
    else:
        P = cv2.warpAffine(P, np.float32([[k, 0, 600 - nx * k], [0, k, top - ny * k]]), (W, H), flags=cv2.INTER_CUBIC)
    P = np.clip(P, 0, 1)
    if hanger is not None:
        P = P + hanger * (1 - P[..., 3:]) if s.get("hang") else hanger + P * (1 - hanger[..., 3:])
    # on the finished frame (px): unreadable brand labels, and background seen through the hanger
    for x0, y0, x1, y1, *keep in s.get("label", []):  # a fifth number darkens it to a plain label
        m = np.zeros((H, W), np.float32)
        m[y0:y1, x0:x1] = 1
        m = cv2.GaussianBlur(m, (0, 0), 3)[..., None]
        P = P * (1 - m) + cv2.GaussianBlur(P, (0, 0), 9) * np.float32([(keep or [1])[0]] * 3 + [1]) * m
    for h in s.get("hole", []):
        m = Image.new("L", (W, H), 0)
        ImageDraw.Draw(m).polygon([tuple(q) for q in h["poly"]], fill=255)
        m = np.array(m) > 0
        if "dark" in h:  # only what is darker than this
            m &= (P[..., :3].mean(-1) / np.maximum(P[..., 3], 1e-3)) < h["dark"]
            m = cv2.dilate(m.astype(np.uint8), np.ones((5, 5))) > 0
        P = P * (1 - cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2))[..., None]
    hk = hook()
    P = hk + P * (1 - hk[..., 3:])
    al = P[..., 3:]
    return Image.fromarray((np.clip(np.dstack([np.where(al > 0, P[..., :3] / np.maximum(al, 1e-4), 0), al]), 0, 1) * 255 + 0.5).astype(np.uint8))


def place(slug):
    s = SPEC["pieces"][slug]
    img = frame(s)
    behind = {}
    if s.get("back"):  # the same garment from behind, on the same frame (ADR 0029)
        frame(s["back"]).save(os.path.join(OUT, slug + "-back.webp"), quality=84, alpha_quality=90, method=6)
        behind = {"back": f"/assets/samples/hang/{slug}-back.webp", "backPage": s["credit"]["backPage"]}
    big = os.path.join(OUT, slug + ".webp")
    img.save(big, quality=84, alpha_quality=90, method=6)
    img.resize((600, 750), Image.LANCZOS).save(os.path.join(OUT, slug + "-600.webp"), quality=82, alpha_quality=88, method=6)

    # its shadow on the wall, light from the left; tiny, because it is all blur
    sh = np.array(img)[..., 3].astype(np.float32) / 255
    sh[:NECK] = 0
    sh = 0.2 * cv2.GaussianBlur(sh, (0, 0), 34) + 0.16 * cv2.GaussianBlur(sh, (0, 0), 12)
    sh = cv2.warpAffine(sh, np.float32([[1, 0, 34], [0, 1, 26]]), (W, H))
    sh = cv2.resize(sh, (120, 150), interpolation=cv2.INTER_AREA)
    Image.fromarray(np.dstack([np.zeros((150, 120, 3), np.uint8), (sh * 255).astype(np.uint8)])).save(os.path.join(OUT, slug + "-shadow.webp"), quality=60, alpha_quality=80, method=6)

    c = s["credit"]
    credit = {k2: c[k2] for k2 in ("source", "id", "page", "author", "authorUrl", "licence", "licenceUrl")}
    return slug, {
        "file": f"/assets/samples/hang/{slug}.webp", "small": f"/assets/samples/hang/{slug}-600.webp", "shadow": f"/assets/samples/hang/{slug}-shadow.webp", "w": W, "h": H, "bytes": os.path.getsize(big),
        "cutout": True, **behind,
        "category": s["category"], "store": "rail", **credit, "downloaded": SPEC["downloaded"],
    }


if __name__ == "__main__":
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    slugs = sys.argv[2:] or list(SPEC["pieces"])
    lenders = {WOOD: "hang", CLIP: "clip"}
    crop([k for k, v in lenders.items() if any(SPEC["pieces"][s].get(v) for s in slugs)] + [SPEC["pieces"][s]["file"] for s in slugs]
         + [SPEC["pieces"][s]["back"]["file"] for s in slugs if SPEC["pieces"][s].get("back")])
    with ProcessPoolExecutor(6) as pool:
        done = dict(pool.map(place, slugs))
    path = os.path.join(SAMPLES, "CREDITS.json")
    credits = json.load(open(path, encoding="utf8"))
    credits["files"].update({f"hang/{k}": v for k, v in done.items()})
    json.dump(credits, open(path, "w", encoding="utf8"), indent=2, ensure_ascii=False)
    print(f"{len(done)} pieces, {sum(v['bytes'] for v in done.values()) // 1024} KB of cut-outs")
