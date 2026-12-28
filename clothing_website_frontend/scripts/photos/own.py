"""
The store's own photos, ready for the rail and the table (docs/PHOTO_GUIDE.md).

    npm run photos                 every folder in photos/
    npm run photos -- "Red shirt"  only that one

One folder per piece, named as the product is named in the ERP:

    photos/Red check jacket/front.jpg          needed
    photos/Red check jacket/back.jpg           lets shoppers turn it all the way round
    photos/Red check jacket/detail-collar.jpg  as many as you like; the name becomes the caption
    photos/Red check jacket/cut.json           only when the automatic cut goes wrong: any key of
                                               scripts/samples/hanging.json, under "front" or "back"
    photos/Tan boots/stand.jpg                 instead of front.jpg for what can't hang: shoes, bags, hats, belts
                                               (ADR 0030; its cut.json takes keys of standing.json, under "stand")

It checks each photo and says in plain words what to shoot again, cuts the garment out, hangs it on the
frame every garment shares (or stands it on the table's), and writes photos/ready/<piece>/: numbered files to upload in the ERP, look.jpg
to check them by eye, and captions.txt with the caption for each file.

Everything happens on this computer. Colours are never changed (law 4), nothing is generated (law 7), and
location data is left out of every file. The work is scripts/samples/hang.py's; same Python packages.
"""
import json, os, re, shutil, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "samples"))
import cv2
import numpy as np
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
KINDS = (".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif")
WALL = (217, 218, 213)
WIDTH = 900  # a garment's width on the 1200 px frame, unless it is long and its height decides

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass


def open_photo(path):
    """Upright, whatever way the phone was held, in plain sRGB pixels, with nothing else from the file."""
    try:
        im = ImageOps.exif_transpose(Image.open(path))
    except Exception:
        raise ValueError("could not be opened. On an iPhone, choose Settings, Camera, Formats, Most Compatible")
    icc = im.info.get("icc_profile")
    im = im.convert("RGB")
    if icc:  # an iPhone's wider colours, said in the web's
        import io
        from PIL import ImageCms
        try:
            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"))
        except ImageCms.PyCMSError:
            pass
    im.info.clear()
    return im


def find(folder, stem):
    for f in sorted(os.listdir(folder)):
        name, ext = os.path.splitext(f)
        if name.lower() == stem and ext.lower() in KINDS:
            return os.path.join(folder, f)
    return None


def softness(grey):
    """0 = sharp, 1 = blurred: how little is lost by blurring it again."""
    grey = grey.astype(np.float32)
    worst = 0
    for axis in (0, 1):
        again = cv2.blur(grey, (1, 11) if axis == 0 else (11, 1))
        was, now = np.abs(np.diff(grey, axis=axis)), np.abs(np.diff(again, axis=axis))
        total = float(was.sum())
        worst = max(worst, 1 - float(np.maximum(0, was - now).sum()) / total) if total else 1
    return worst


def check(rgb, mask, stands=False):
    """
    What is wrong with a photo, in words for the person who took it.
    rgb = the whole photo (uint8), mask = where the garment is (0-1), stands = shoes, a bag, a hat. Returns (must shoot again, better next time).
    """
    again, better = [], []
    on = mask > 0.5
    if on.mean() < 0.01:
        return ["nothing was found: stand it alone on a plain sheet"] if stands else ["no garment was found: hang it alone on a plain wall"], []
    ys, xs = np.where(on)
    top, bottom, left, right = ys.min(), ys.max(), xs.min(), xs.max()
    tall = bottom - top + 1
    size, it, way = (max(tall, right - left + 1), "it", "across") if stands else (tall, "the garment", "tall")
    # the rail it hangs from may run out of the photo, and so may the hook: neither is this thick
    thick = 0.07 * tall
    sides = [n for n, line in (("top", on[0]), ("bottom", on[-1]), ("left", on[:, 0]), ("right", on[:, -1])) if line.sum() > thick]
    if sides:
        again.append(f"{it} runs out of the photo at the {' and '.join(sides)}: step back until all of it shows")
    if size < 900:
        again.append(f"{it} is only {size} pixels {way}: stand closer, or send the original file (chat apps shrink photos)")
    elif size < 1500:
        better.append(f"{it} is {size} pixels {way}; from 1500 it stays sharp in Look closer")

    small = min(1, 1400 / size)
    box = rgb[top : bottom + 1, left : right + 1]
    grey = cv2.cvtColor(cv2.resize(box, None, fx=small, fy=small, interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
    if softness(grey) > 0.5:  # thirty sharp photos measure 0.11 to 0.34; the same ones blurred, 0.52 and up
        again.append("it is blurred: rest the phone on something and tap {it} to focus")

    lab = cv2.cvtColor(rgb.astype(np.float32) / 255, cv2.COLOR_RGB2LAB)
    near = cv2.dilate(on.astype(np.uint8), np.ones((3, 3)), iterations=max(4, size // 60)) > 0
    wall = lab[~near]
    if len(wall) > 1000:
        a, b = np.median(wall[:, 1]), np.median(wall[:, 2])
        if np.hypot(a, b) > 14:
            better.append(f"the {'sheet' if stands else 'wall'} looks {'yellow' if b > abs(a) else 'blue' if -b > abs(a) else 'pink' if a > 0 else 'green'}: if it is white, use daylight and switch the lamps off, or colours will look wrong")
        if wall[:, 0].std() > 24:
            better.append(f"the background is busy: a plain {'sheet' if stands else 'wall'} gives a cleaner edge")
    mid = (left + right) // 2
    l, r = lab[..., 0][:, :mid][on[:, :mid]], lab[..., 0][:, mid:][on[:, mid:]]
    if len(l) and len(r) and r.mean() - l.mean() > 9:
        better.append("the light comes from the right: the shop's window is on the left")
    return again, better


def colour(img):
    """The garment's middle colour, below the hanger."""
    px = np.array(img.resize((300, 375)))[90:]
    px = px[px[..., 3] > 250][:, :3]
    return np.median(cv2.cvtColor(px[None].astype(np.float32) / 255, cv2.COLOR_RGB2LAB)[0], axis=0)


def slug_of(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "piece"


def cut(job):
    import hang, stand
    return (stand if job["stands"] else hang).frame(job["spec"], job["cache"])


def pieces(folder, only):
    names = sorted(d for d in os.listdir(folder) if d != "ready" and os.path.isdir(os.path.join(folder, d)))
    if only:
        wanted = {slug_of(o) for o in only}
        missing = wanted - {slug_of(n) for n in names}
        if missing:
            raise SystemExit(f"No such folder in photos/: {', '.join(sorted(missing))}")
        names = [n for n in names if slug_of(n) in wanted]
    return names


def look(before, sides, out):
    """The photo as taken, then each side as the shop will hang it."""
    sheet = Image.new("RGB", (640 * (1 + len(sides)), 800), WALL)
    photo = ImageOps.contain(before, (620, 780))
    sheet.paste(photo, ((640 - photo.width) // 2, (800 - photo.height) // 2))
    for i, img in enumerate(sides, 1):
        small = ImageOps.contain(img, (640, 800), Image.LANCZOS)
        sheet.paste(small, (640 * i, 800 - small.height), small)
    sheet.save(out, quality=88)


def main(args):
    folder = next((a[7:] for a in args if a.startswith("--from=")), os.path.join(ROOT, "photos"))
    args = [a for a in args if not a.startswith("--")]
    if not os.path.isdir(folder) or not pieces(folder, []):
        raise SystemExit("No photos yet. Make a folder for each piece in photos/, with front.jpg in it (stand.jpg for shoes and bags). See docs/PHOTO_GUIDE.md")
    names = pieces(folder, args)
    from rembg import new_session
    import hang
    session = new_session("isnet-general-use")
    said, jobs, good = {}, [], {}
    with tempfile.TemporaryDirectory() as cache:
        os.makedirs(os.path.join(cache, "crops"))
        for name in names:
            here = os.path.join(folder, name)
            notes = said.setdefault(name, [])
            spec = {}
            if os.path.exists(os.path.join(here, "cut.json")):
                spec = json.load(open(os.path.join(here, "cut.json"), encoding="utf8"))
            stands = find(here, "stand") is not None
            for side in ("stand",) if stands else ("front", "back"):
                path = find(here, side)
                if not path:
                    notes.append("AGAIN  front: there is no front.jpg (or stand.jpg, for shoes and bags)" if side == "front" else "note   back: no back.jpg, so shoppers can't turn it round")
                    continue
                try:
                    im = open_photo(path)
                except ValueError as e:
                    notes.append(f"AGAIN  {side}: {e}")
                    continue
                mask = np.array(session.predict(im)[0].resize(im.size, Image.LANCZOS)).astype(np.float32) / 255
                again, better = check(np.array(im), mask, stands)
                notes += [f"AGAIN  {side}: {x}" for x in again] + [f"better {side}: {x}" for x in better]
                if again:
                    continue
                key = f"{slug_of(name)}-{side}"
                im.save(os.path.join(cache, key + ".png"), compress_level=1)
                own = {"file": key, **({} if stands else {"w": WIDTH}), **spec.get(side, {})}
                jobs.append({"name": name, "side": side, "stands": stands, "photo": im, "cache": os.path.join(cache, "crops"), "spec": own})
        hang.crop([j["spec"]["file"] for j in jobs], cache, os.path.join(cache, "crops"))
        with ProcessPoolExecutor(min(6, max(1, len(jobs)))) as pool:
            for j, img in zip(jobs, pool.map(cut, [{k: j[k] for k in ("spec", "cache", "stands")} for j in jobs])):
                good.setdefault(j["name"], {})[j["side"]] = (img, j["photo"])

    for name in names:
        out = os.path.join(folder, "ready", slug_of(name))
        shutil.rmtree(out, ignore_errors=True)  # only ever holds what this script made
        sides = good.get(name, {})
        first = next((s for s in ("front", "stand") if s in sides), None)
        if first:
            os.makedirs(out)
            files = []

            def keep(img, stem, ext, caption, **how):
                file = f"{len(files) + 1}-{stem}{ext}"
                img.save(os.path.join(out, file), **how)
                files.append((file, caption))

            front, photo = sides[first]
            keep(ImageOps.contain(photo, (1600, 2000)), "photo", ".jpg", name, quality=86)
            keep(front, first, ".webp", f"cutout: {name}", quality=84, alpha_quality=90, method=6)
            if "back" in sides:
                keep(sides["back"][0], "back", ".webp", f"cutout-back: {name}, back", quality=84, alpha_quality=90, method=6)
                if np.linalg.norm(colour(front) - colour(sides["back"][0])) > 22:
                    said[name].append("better back: its colour is far from the front's. Is it the same piece, in the same light?")
            for f in sorted(os.listdir(os.path.join(folder, name))):
                stem, ext = os.path.splitext(f)
                if stem.lower().startswith("detail") and ext.lower() in KINDS:
                    words = re.sub(r"^detail[-_ ]*", "", stem, flags=re.I).replace("-", " ").replace("_", " ").strip()
                    try:
                        im = open_photo(os.path.join(folder, name, f))
                    except ValueError as e:
                        said[name].append(f"AGAIN  {f}: {e}")
                        continue
                    if max(im.size) < 1600:
                        said[name].append(f"better {f}: only {max(im.size)} pixels; 2400 shows the fabric best")
                    keep(ImageOps.contain(im, (2400, 2400)) if max(im.size) > 2400 else im, slug_of(stem), ".webp", f"detail: {words[:1].upper() + words[1:] if words and not words.isdigit() else name}", quality=82, method=6)
            look(photo, [s[0] for s in sides.values()], os.path.join(out, "look.jpg"))
            with open(os.path.join(out, "captions.txt"), "w", encoding="utf8") as t:
                t.write(f"{name}\n\nIn the ERP open the product, then its images. For each file, type the caption first, then add that one file.\n\n")
                t.writelines(f"{file:28}  {caption}\n" for file, caption in files)
        state = "ready" if first else "NOT READY"
        print(f"\n{name}: {state}" + (f"  (look at photos/ready/{slug_of(name)}/look.jpg)" if first else ""))
        for line in said[name]:
            print(f"  {line}")
    print(f"\n{sum(bool(good.get(n)) and 'back' != next(iter(good[n])) for n in names)} of {len(names)} ready")


if __name__ == "__main__":
    main(sys.argv[1:])
