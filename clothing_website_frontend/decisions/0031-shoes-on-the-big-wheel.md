# 0031: Shoes ride the reference video's wheel

- Status: Accepted. Changes [0030](0030-what-cannot-hang-stands.md) for shoes only; bags, hats and belts keep the table.
- Date: 2026-12-28
- Deciders: founder ("make the similar view in visual scroll like very accurately same for the shoes only sports … make shoes
  section not like this of bag make look same like in video"), engineering

## Context
ADR 0030 put shoes and bags on the same turning table and set aside the video's own screen. The founder wants that screen for shoes.

## Decision
- **The video's screen, measured.** Two thin circles (radius 831 and 700 on its 1440 × 916 picture), one shoe large and level in
  focus, the next ones climbing from the lower left, the last ones over the top to the right, each on its own soft shadow. Name, price and
  "View details" top left, sizes bottom right four to a row, the ridged wheel bottom centre. The numbers are in `src/scenes/orbit/arc.js`.
- **The ridged wheel is the control**: drag it, flick it, click either half, or use the arrow keys. Dragging the shoes, scrolling
  sideways and clicking a shoe work too. It has no end.
- **Plain photos and CSS, no canvas**, so it is the same picture on every device, with or without a graphics card.
- **A shoe's own page** floats over the same circles instead of standing on the stone table, and ends with "More shoes".
- **The demo shop sells sports shoes only**: seven, facing left as in the video.
- **Piece and collection pages opt out of Next's shared empty frame** (`export const instant = false`). The dev overlay reported
  "URL data accessed outside of `<Suspense>`". A Suspense fallback would remove the notice by showing a placeholder first; these pages are built
  ahead, so the tap waits for the finished page, and it is complete without JavaScript.

## Different from the video, on purpose
- **The ground is the shop's own colour**, not white: sections never get a colour each (law 2).
- **Add to Bag and Order on WhatsApp are buttons.** In the video a tap on a size buys it, which is easy to do by mistake.
- **Vertical scroll is always the page's.** A stage that catches it traps people on a phone.
- The name is in the shop's own typeface.

## Readings of the law
- **Law 3, light only.** `ShoeFloor.module.css` may use a gradient for the soft shadow behind a shoe, `Orbit.module.css` for the round of the
  ridged wheel, and both may be round. `scripts/forbid.mjs` allows those two files only those things.
- **Law 4.** The shadow is behind the shoe; the photo itself is untouched.
- **One piece per viewport.** One shoe is in focus, and only its name, price and buttons are there.

## Consequences
- **Photograph a shoe from the side, toe to the left**, one shoe rather than the pair ([PHOTO_GUIDE.md](../docs/PHOTO_GUIDE.md)). A photo is never
  mirrored to make it fit, because lettering would read backwards.
- The site still decides by name, then category, what is a shoe. Nothing new is stored in the backend.
- **The seven demo photos are stand-ins** from Pixabay, credited at `/credits`. Nike, Jordan, Adidas and Asics marks show on some of them.
  They must be replaced with the shop's own photos before the site is public.

## Evidence
- 516 unit tests and 200 browser tests pass (phone, desktop and phone without JavaScript); 9 tests pass on the real backend in the sandbox.
- Every shoe place is within 40 px of the video's on its 1440 × 916 picture (`tests/unit/orbit.test.js`).
- In development, the piece and collection pages no longer report the `<Suspense>` notice.
- Home JavaScript 146.8 KB of 150 KB. Not tested on a real phone.
