# Your own photos on the rail and the table

A phone is enough. Allow about 10 minutes a piece. Start with **one piece**, go through every step, then do the rest.

## 1. Set up once

- A **plain wall**, white or light grey. Nothing else in the photo.
- **Daylight from a window on the left** of the garment. Switch the lamps off: they turn colours yellow.
- Hang the garment from a **thin nail or a thin rail**, so that nothing thicker than the hanger's hook shows above it.
  A door handle or a hand gets cut out together with the garment.
- Use the **same hanger** for every piece, and do up the buttons or zip as you want them seen.
- Rest the phone on a chair or stack of books, level with the **middle** of the garment, 2 metres away. Mark the spot.
- On an iPhone, HEIC photos are fine.

## 2. Take the photos

| Photo | How | File name |
|---|---|---|
| **Front** (needed) | The whole garment, hook to hem, with some wall all round. Tap it to focus | `front.jpg` |
| **Back** | Turn the garment round. Don't move the phone | `back.jpg` |
| **Close-ups** | Collar, fabric, label, cuff: as many as you like | `detail-collar.jpg`, `detail-fabric.jpg` … |

With a back photo, shoppers can turn the piece all the way round. Without one the site only shows its front: it never
makes a back up.

Copy the **original files** by cable or a cloud drive. WhatsApp and Viber shrink photos too much.

### Shoes, bags, hats and belts

Bags, hats and belts stand on the turning table and shoes ride the shoe wheel, so all are photographed standing:

- Put the thing on a **plain light sheet** that runs up the wall behind it.
- **Shoes: one shoe, straight from the side, toe to the left.** All of them the same way, or the wheel looks untidy.
- Hold the phone **a little above it**, looking slightly down, about a metre away.
- Turn a bag or a hat to its best side, a little towards you. The same window on the left, lamps off.
- Name the photo `stand.jpg` instead of `front.jpg`. There is no `back.jpg`: use `detail-back.jpg` for the other side.

## 3. Put them in folders

One folder per piece, named as the product is named in the ERP, inside a folder called `photos` in this project:

```
photos/
  Red check jacket/
    front.jpg
    back.jpg
    detail-collar.jpg
  Tan boots/
    stand.jpg
    detail-sole.jpg
```

## 4. Run one command

```powershell
npm run photos
```

For one piece only:

```powershell
npm run photos -- "Red check jacket"
```

It checks every photo, then cuts the garment out and hangs it. What it says:

| It says | It means |
|---|---|
| `ready` | Open `look.jpg` in `photos/ready/<piece>/`: your photo, then the front and back, or the thing standing, as the shop will show them |
| `AGAIN` | This photo can't be used (cut off, blurred or too small). It says what to change |
| `better` | It works, and would look better if you changed this |

**Always look at `look.jpg`.** The cut-out is automatic, and now and then keeps something it shouldn't.

Your photos stay on this computer. Colours are never changed, and location data is left out of the finished files.

## 5. Add them in the ERP

Open the product, then its images. `captions.txt`, beside the finished files, lists each file with its caption.
**Type the caption first, then add that one file.** The caption tells the site what the photo is:

| File | Caption |
|---|---|
| `1-photo.jpg` | Red check jacket |
| `2-front.webp` | `cutout: Red check jacket` |
| `3-back.webp` | `cutout-back: Red check jacket, back` |
| `4-detail-collar.webp` | `detail: Collar` |
| `2-stand.webp` (shoes, bags …) | `cutout: Tan boots` |

The site shows them once it refreshes its copy of the catalogue.

## When it lands in the wrong place

The site puts a piece on a rail, the shoe wheel or the table by its name, then by its category in the ERP. "Tan boots" goes to *Shoes*
whatever its category; a name that says nothing, like "Himal 2", goes by the category *Footwear* or *Fashion Accessories*.

## When a cut goes wrong

Taking the photo again against a plain wall is nearly always quicker. If you can't, add `cut.json` to the piece's folder. It
takes the same settings as [hanging.json](../scripts/samples/hanging.json), under `front` or `back`
(for shoes and bags, those of [standing.json](../scripts/samples/standing.json), under `stand`). This one says where the
hook meets the hanger, as a share of the garment's width and height:

```json
{ "front": { "neck": [0.5, 0.12] } }
```

The command is [own.py](../scripts/photos/own.py); its checks are tested by `npm run photos:test`. It needs Python with rembg,
pymatting, OpenCV, Pillow and NumPy (and pillow-heif for HEIC). All of them are installed on the computer it was made on.
