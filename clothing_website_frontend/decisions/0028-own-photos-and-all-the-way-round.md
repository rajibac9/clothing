# 0028: The store's own photos, and a garment that turns all the way round

- Status: Accepted; the button is now a Front | Back switch, on the home rail too ([0029](0029-front-and-back-you-can-see.md)). Extends [0024](0024-real-clothes-on-the-rack.md) and [0026](0026-you-move-the-clothes-answer.md).
- Date: 2026-12-28
- Deciders: founder ("go ahead with the next item in the visual direction roadmap"), engineering

## Context
Item 1 of the roadmap is the store's own photos, front and back. Only the store can take them. But nothing was ready for
them: the cut-out script needed hand-drawn settings for each stock photo, told nobody what was wrong with a photo, and the
site had no place for a back.

## Decision
- **One command, `npm run photos`** ([own.py](../scripts/photos/own.py), [PHOTO_GUIDE.md](../docs/PHOTO_GUIDE.md)). It
  checks each photo and says in plain words what to change, cuts it out on the frame every garment shares, and writes
  the files with the captions the ERP needs. The cutting is `hang.py`'s, now shared.
- **A back is one more photo:** `alt_text` `cutout-back: <name>` → `cutout.back`. No backend change.
- **With a back, the garment turns right round.** Drag it, or press "See the back". It is drawn as two halves that meet at
  the side seams, measured from the photo; the hook stays on the bar and the hanger swivels under it. It always comes to
  rest on a side, without overshoot.
- **Everyone gets the back:** a swap of photo without WebGL or with reduced motion, and a picture under the
  details without JavaScript.
- **No back photo, no button.** No demo piece has one: none of the sample photos shows a garment from both sides, and
  mirroring a front would show shoppers something untrue (law 7).

## Also fixed
**Uploaded garments hung in a black box in 3D.** The WebGL layer fetched photos without saying it accepts WebP, so the
resizer answered with JPEG, which has no transparency. Only uploads go through the resizer, so the demo never showed it.
`cloth.js` now asks as an `<img>` does; `tests/e2e/rack-motion.spec.js` guards it.

## Considered
- *Cutting out in the browser or a paid service.* A new dependency or a bill for each photo, and the photos would leave the shop.
- *Loading the back with the page.* It is fetched after everything else, so the first photo is no slower.

## Consequences
- Each file is uploaded with its own caption, one at a time: the ERP gives files added together the same caption.
- The command needs Python on the computer that runs it. A worker in the backend is still wanted (BACKEND_UPGRADE).
- The automatic cut can keep a hook or a hand, so a person looks at `look.jpg` before uploading.

## Evidence
The photo checks were set on 30 real photos: sharp ones score 0.11–0.34 for blur, and the same photos clearly blurred 0.52
and up; the limit is 0.5. The files the command makes were uploaded through the ERP's own staff API in the sandbox and seen on
the site on desktop, phone and without JavaScript. Tests: `tests/e2e/turn-round.spec.js`, `tests/sandbox/live-erp.test.js`,
`scripts/photos/test_own.py`. **Not verified:** a store's own photos, a true front and back pair (tests borrow another
garment's photo), or a real phone.
