# 0026: You move, the clothes answer

- Status: Accepted. Extends [0024](0024-real-clothes-on-the-rack.md). Amends [0023](0023-rack-home-and-colour.md) on one
  point: the kinds nav now stays at the top while you scroll the Rack (the shop's own bar still doesn't).
- Date: 2026-12-27
- Deciders: founder ("lets work on this visual skills betterly with better UX experience … a better direction preview and
  working betterly 3d motion"), engineering

## Context
After 0024 the clothes looked real but only moved when you dragged a rail. Scrolling, which is what everyone does, slid a
flat page past a still picture. The wall was one even grey, so nothing said where the light came from. The piece page, where
someone decides to buy, was the least 3D page on the site.

## Decision
One rule for all motion: **nothing moves by itself; the shopper moves, and the clothes answer.** There is no autoplay,
idle sway or camera flight. The values are in [VISUAL_DIRECTION.md](../docs/VISUAL_DIRECTION.md).

- **Scrolling is walking past the rail.** Scroll speed becomes air that reaches the garments one after another. A rail's
  clothes glide forward as it comes into view. The bar tilts with your eye level.
- **Cloth moves as a wave.** Shoulders, hem and tail are three springs, each later than the one above, plus a swing
  towards you and away (`src/scenes/rack/hang.js`). At rest nothing is drawn.
- **A window on the wall.** Daylight falls from the left at a slant that follows the shop's clock (day, evening, lamp at
  night). It is drawn on the wall behind the clothes, never over a garment (law 4). It uses the four tokens and is light,
  so it falls under the Rack's gradient exception (law 3).
- **The piece page hangs the same cloth.** Drag to turn it, up to 38° each way. A cut-out has no back, so it can't turn
  further. "Look closer" enlarges it 2.2×, by a real button, a click, Escape and the arrow keys.
- **The garment carries over** from the rail to its own page (React `ViewTransition`, 480 ms, no package).
- **Finding things.** The kinds nav sticks and marks the rail you are on, with the bag beside it. A piece page ends with
  "Also on this rail". Going back returns to the garment you left.
- **Add to Bag tugs the garment** you just took.

## Considered
- *A walkable three.js shop.* Heavier (~120 KB before a garment), slower to shop on a phone, and the demo Gallery already
  shows that idea.
- *Scroll-locked camera scenes.* They take the scroll away from someone who is trying to buy.
- *3D models of garments.* They need a scan or a model per piece. A small Nepali shop has a phone and a hanger.

## Rules that keep it smooth
- A photo is unpacked off the main thread, and photos go to the GPU one per frame. Doing neither froze scrolling for up to
  994 ms on a 4× slowed processor.
- Garments at rest cost nothing: under 0.05° and 0.4°/s they are set to zero and drawing stops.
- Under the cloth the CSS rail is what you click. It follows whenever the rail slides, and waits only while the page itself
  scrolls. Waiting for the cloth to settle made a click after a drag land on the previous garment.
- The front photo loads first; the queue behind it is `fetchPriority="low"`.
- The piece-page motion code (`hang-one.js`) loads only when its garment is near.

## Consequences
- The home page's JavaScript was 149.7 KB of the 150 KB budget; [0027](0027-bar-bag-visit-and-orders-the-erp-can-take.md) made room.
- The sticky kinds nav passes over garments while you scroll. It is a solid 44 px bar, so it hides and never tints.
- Browser back doesn't play the page transition; the page is simply there.
- Turning past 38° needs a photo of the back (roadmap 1).

## Evidence
See "Measured" in [VISUAL_DIRECTION.md](../docs/VISUAL_DIRECTION.md). Tests: `tests/unit/rack.test.js` ("you move, the clothes
answer") and `tests/e2e/rack-motion.spec.js`. **Not verified:** a real phone. Every number is from one laptop.
