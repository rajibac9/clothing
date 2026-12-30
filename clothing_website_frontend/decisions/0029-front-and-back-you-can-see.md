# 0029: Front | Back, on the home rail and the piece page

- Status: Accepted (the switch's place and look: [0043](0043-a-logo-and-an-address-for-everything.md)). Extends [0028](0028-own-photos-and-all-the-way-round.md); amends the sources in [0018](0018-licensed-stock-samples-for-demo-stores.md).
- Date: 2026-12-28
- Deciders: founder ("the clothes' other side, the back side, are not visible … start a direction to show it also"), engineering

## Context
Since ADR 0028 a garment can turn right round, but only if its back was photographed, and no demo piece had such a photo.
So nobody could see it. The founder's reference video shows it plainly: a `Front | Back` switch under the garment, which
spins to a second photo.

## Decision
- **`Front | Back` replaces "See the back".** Both words are always there and the ink marks the side you are looking at
  (`src/ui/Sides.jsx`). It sits at the garment's foot, 44 px to touch, on the piece page **and on the home rail**.
- **The back is seen on the hanger only.** It is not repeated below the buy buttons (founder, 2026-12-28); only without
  JavaScript, where nothing can turn, is it a picture there.
- **One photo standard**, and what the backend must keep and add for it: [CHANGES_FOR_BACKEND.md](../CHANGES_FOR_BACKEND.md).
- **On the rail** only the garment in front has it. It turns in place on its hook, and faces you again when it leaves the
  front or the rail leaves the screen. Dragging still slides the rail; on the piece page a drag turns the garment.
- **Real pairs in the demo shop.** A leather biker jacket, a hooded shearling coat and a leather coat, each photographed
  from both sides by the same photographer. The leather jacket opens the home page, so the switch is on the first screen;
  the coats start the rail now called *Coats & tailoring*.
- **A new source: Wikimedia Commons**, for pairs only. Licence CC BY-SA 4.0: `/credits` names the photographer, links both
  photos and the licence, and says what was changed; the cut-outs carry the same licence. ADR 0018 had ruled
  Commons out for its thin search results, not its licence.
- **Still no back photo, no switch.** The other pieces show their front only. A back is never mirrored, drawn or generated (law 7).

## Considered
- *Generating backs for the other pieces.* Against law 7, and a shopper would be shown something that may not be true.
- *Pairs from two similar garments.* The seams, colour and hem would not match; it is the same untruth.
- *A denim jacket photographed from both sides* (Flickr, CC BY). Its back photo cuts off the sleeves, so it was left out,
  and so were cargo trousers whose photos stop above the ankles.
- *Swiping the home garment to turn it.* Sideways already moves the rail.

## Consequences
- The back's photo is fetched only for the garment in front, after the page has loaded. If it never arrives, the switch goes away.
- A real shop gets the switch by uploading one more photo a piece, with the caption from [PHOTO_GUIDE.md](../docs/PHOTO_GUIDE.md).
- If the graphics card gives up during a turn, the side the shopper chose stays, as the plain photo.

## Evidence
165 browser tests, 438 unit tests and the 8 tests on the real ERP pass. First photo on slow 4G with the processor slowed 4×
(one run): home 1.7 s on phone and desktop; the leather jacket's page 2.1 s and 2.0 s. Home JavaScript 146.7 KB of 150 KB.
`tests/e2e/turn-round.spec.js` turns it on both pages with cloth, without WebGL and with reduced motion, and checks a back
that fails to load, and a graphics card that gives up half way. **Not verified:** a real phone.
