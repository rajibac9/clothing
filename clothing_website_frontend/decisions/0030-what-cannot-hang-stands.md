# 0030: What can't hang stands on a table that turns

- Status: Accepted; shoes have since moved to their own wheel ([0031](0031-shoes-on-the-big-wheel.md)). Extends [0024](0024-real-clothes-on-the-rack.md) and [0026](0026-you-move-the-clothes-answer.md).
- Date: 2026-12-28
- Deciders: founder ("this concept is for clothes, how about footwears, shoes, sandals, slippers and all things that can not be
  hanged … make it better, that aligns with our website"), engineering

## Context
The Rack hangs everything from a steel bar. A shoe, a bag or a hat on a hanger looks wrong. The founder's reference video
shows shoes on a wheel you scrub: one large in front, the others round it.

## Decision
- **A round table that turns.** A stone top in a steel hoop with marks like a ruler, on three wires from the ceiling the rails
  hang from, in the same window light. The chosen piece stands at the front edge; the rest stand round behind it. The table
  itself is the video's wheel: drag, flick, sideways scroll, arrow keys, arrows or marks turn it, and it has no end.
- **The shop beside it is the rail's**: the same tag, sizes, Add to Bag and WhatsApp. Add to Bag lifts the thing and sets it down.
- **The site decides by itself** what stands (`stands()` in `src/lib/garment-kind.js`): the owner's word (`kind`), then the piece's
  name, then its category. Shoes, sandals, slippers, boots, chappals and juttis go to *Shoes & sandals*; bags, belts, hats,
  caps and jewellery to *Bags & accessories*. Shawls and scarves hang. A shop with none of these has no table.
- **One standing frame** for photos: 1200 × 1200, transparent, touching the table at y 1104 (92%), centred. Any transparent
  square photo with its foot near there works; `npm run photos` makes it from `stand.jpg` ([PHOTO_GUIDE.md](../docs/PHOTO_GUIDE.md)).
- **Everywhere else it stands too**: its own page and Look closer, "Also on this table", the bag, and the Shop menu.
- **The room is shared code** (`src/scenes/room.js`): wall, light, photos and loss of the graphics card. Clothes and tables are
  two painters on it, so they stay in one light.

## Readings of the law
- **Law 3, light only.** `Disc.module.css` may use one gradient, for the round of the steel hoop, as the rail's bar does, and 50% radius,
  because a circle seen from the front is an ellipse. `scripts/forbid.mjs` allows that file only those two.
- **Law 7.** The photos are real, cut out by code; the table is code. Nothing is generated.
- **546 px garment height on a phone.** A pair of shoes is wider than tall, so it fills the screen's *width* on its own page and is as
  tall as that makes it. Price, sizes, both buttons and the cash-on-delivery note stay in sight.

## Considered
- *Shelves in a grid.* A card grid, which the product rules forbid, and no motion.
- *The video's wheel as a control under a floating shoe.* A second thing to learn. Turning the table is the control.
- *A shoe rack or boxes on the floor.* Each kind would need furniture of its own; one table takes them all.
- *Real 3D models.* One scan a product, which no small shop will do.

## Consequences
- **A thing turns at most 30° each way** as it goes round, and 24° under the pointer. One photo has one good side, and it is
  never made up. So there is no Front | Back for things that stand yet; add the other side as an ordinary photo.
- Too few things don't leave a gap: the table never stops on an empty seat.
- "One size" is chosen already, and is no longer written as "size One size" in the bag or the message.
- The demo shop has 16 new pieces with stock photos from Pixabay, credited at `/credits`. Two brand labels are blurred.

## Evidence
Before shoes moved to the wheel, on the production build: 484 unit tests and 181 browser tests passed, 9 tests passed on the real backend in the
sandbox, and the home page's JavaScript was 146.8 KB (limit 150). Not tested on a real phone.
