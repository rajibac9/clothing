"""
People wearing the clothes, cut out head to toe (ADR 0042): real photographs of
real people in real clothes, put on one frame by code (law 7). Nothing is
generated, retouched or recoloured: only the background goes.

The frame is 960x1240 with the floor at y = 1216; everybody stands on that line,
1180 px tall times `tall`, their middle at x = 480. src/scenes/looks/plan.js has it in metres.

Writes public/assets/samples/worn/<slug>.webp and <slug>-600.webp, and their
CREDITS.json entries.

    python scripts/samples/worn.py <rawDir> [slug ...]

rawDir holds the originals: reports/raw/worn (git-ignored; worn.json names each source).
Needs python with rembg (birefnet-general-lite), pymatting, opencv, pillow, numpy (developer machine only).
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw
from pymatting import estimate_foreground_ml

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = os.path.join(HERE, "..", "..", "public", "assets", "samples")
OUT = os.path.join(SAMPLES, "worn")
SPEC = json.load(open(os.path.join(HERE, "worn.json"), encoding="utf8"))
W, H, FLOOR, TALL = 960, 1240, 1216, 1180


def outline(name, raw):
    """How much of each pixel is the person (cached: the model is slow)."""
    path = os.path.join(raw, "crops", name + ".npy")
    if not os.path.exists(path):
        from rembg import new_session
        im = Image.open(os.path.join(raw, name + ".jpg")).convert("RGB")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        np.save(path, np.array(new_session("birefnet-general-lite").predict(im)[0].resize(im.size, Image.LANCZOS)))
    return np.load(path).astype(np.float64) / 255


def frame(s, raw):
    rgb = np.array(Image.open(os.path.join(raw, s["file"] + ".jpg")).convert("RGB")).astype(np.float64) / 255
    lo, width = s.get("harden", [0.12, 0.8])
    a = np.clip((outline(s["file"], raw) - lo) / width, 0, 1)
    for p in s.get("erase", []):
        m = Image.new("L", (a.shape[1], a.shape[0]), 0)
        ImageDraw.Draw(m).polygon([(x * a.shape[1], y * a.shape[0]) for x, y in p], fill=255)
        a = a * (1 - cv2.GaussianBlur(np.array(m).astype(np.float64) / 255, (0, 0), 1))
    _, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.3).astype(np.uint8))
    a = a * cv2.dilate((lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8), np.ones((7, 7)))
    f = estimate_foreground_ml(rgb, a)
    ys, xs = np.where(a > 0.5)
    k = TALL * s.get("tall", 1) / (ys.max() - ys.min())
    move = np.float32([[k, 0, W / 2 - np.average(xs) * k], [0, k, FLOOR - ys.max() * k]])
    p = np.clip(cv2.warpAffine(np.dstack([f * a[..., None], a]).astype(np.float32), move, (W, H), flags=cv2.INTER_CUBIC), 0, 1)
    al = p[..., 3:]
    if (al[:, [0, -1]] > 0.1).any():
        raise SystemExit(f"{s['file']}: wider than the frame")
    return Image.fromarray((np.clip(np.dstack([np.where(al > 0, p[..., :3] / np.maximum(al, 1e-4), 0), al]), 0, 1) * 255 + 0.5).astype(np.uint8))


if __name__ == "__main__":
    raw = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    done = {}
    for slug in sys.argv[2:] or SPEC["pieces"]:
        s = SPEC["pieces"][slug]
        img = frame(s, raw)
        big = os.path.join(OUT, slug + ".webp")
        img.save(big, quality=84, alpha_quality=90, method=6)
        img.resize((600, 775), Image.LANCZOS).save(os.path.join(OUT, slug + "-600.webp"), quality=80, alpha_quality=88, method=6)
        c = s["credit"]
        done[f"worn/{slug}"] = {
            "file": f"/assets/samples/worn/{slug}.webp", "small": f"/assets/samples/worn/{slug}-600.webp", "w": W, "h": H, "bytes": os.path.getsize(big),
            "worn": True, "category": s["category"], "store": "line",
            **{k: c[k] for k in ("source", "id", "page", "author", "authorUrl", "licence", "licenceUrl")}, "downloaded": SPEC["downloaded"],
        }
    path = os.path.join(SAMPLES, "CREDITS.json")
    credits = json.load(open(path, encoding="utf8"))
    credits["files"].update(done)
    json.dump(credits, open(path, "w", encoding="utf8"), indent=2, ensure_ascii=False)
    print(f"{len(done)} people, {sum(v['bytes'] for v in done.values()) // 1024} KB")
