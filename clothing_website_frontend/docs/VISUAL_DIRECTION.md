# Visual direction: you move, the clothes answer

The look and motion of the Rack, Closet Nepal's home (story `c-rack`). Decided in
[ADR 0026](../decisions/0026-you-move-the-clothes-answer.md); the bar, bag and visit page in
[ADR 0027](../decisions/0027-bar-bag-visit-and-orders-the-erp-can-take.md); a garment's back in
[ADR 0028](../decisions/0028-own-photos-and-all-the-way-round.md) and [0029](../decisions/0029-front-and-back-you-can-see.md); the table for shoes and bags in
[ADR 0030](../decisions/0030-what-cannot-hang-stands.md), the shoe wheel in [0031](../decisions/0031-shoes-on-the-big-wheel.md); the line of people that opens the home in [0042](../decisions/0042-people-in-the-clothes-open-the-home.md); the closet that opens it for a shop without photos of people, today's bar and the footer in [0041](../decisions/0041-the-closet-hero.md); the logo, the graphite, the shop's own pages and where Front | Back is in [0043](../decisions/0043-a-logo-and-an-address-for-everything.md); the sun, the words beside the people and today's mark in [0044](../decisions/0044-the-opening-sells.md). Tokens, type and layout stay in
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

**The idea in one line:** a quiet wall, daylight from a window, real clothes on one steel bar. They hang still until you
move, and then they move the way cloth would. Bags and hats stand on a round table that turns, in the same light. Shoes ride a big wheel.
The home opens with all of it in one closet, standing open between the two words of the shop's name.

## See it

```
npm run build
npm start -- -p 3140
```

Open `http://localhost:3140/` and try, in this order:

1. Wait for the closet's doors, then move the mouse, press its arrows, or drag the clothes along. Click the one in front.
1. Scroll slowly, then fast. The clothes glide in, then swing one after another.
2. Move the mouse across a garment. It brushes aside.
3. Press **Back** over the red leather jacket's name. It turns round on its hook.
4. Drag the rail, or use its arrows.
5. Press Add to Bag. The garment you took gives a tug.
6. Click a garment. It carries over to its own page.
7. There, drag it to turn it, then press "Look closer".
8. Scroll down to "Also on this rail", then press Back. You return to the garment you left.
9. Press "Shop" in the bar on any page. Every kind swings in on one bar.
10. Press Buy now, or Checkout in the bag, and order. The demo code is 123456; nothing is really ordered.
11. Choose "Shoes". Drag the ridged wheel at the bottom, click a shoe beside the big one, then press "View details".
12. Choose "Bags & accessories". Drag the table round, click a bag at the back, then press Add to Bag.

| | Before | After |
|---|---|---|
| Desktop | ![Desktop before](../reports/visual/direction/before-desktop.jpg) | ![Desktop after](../reports/visual/direction/after-desktop.jpg) |
| Phone | ![Phone before](../reports/visual/direction/before-phone.jpg) | ![Phone after](../reports/visual/direction/after-phone.jpg) |

## Five principles

1. **Nothing moves by itself.** The shopper scrolls, drags or points; the cloth answers, then rests. No autoplay. One exception: the closet's doors open once, when you arrive.
2. **Weight before drama.** The hem follows the shoulders late. Springs settle; nothing bounces or overshoots its place.
3. **Light belongs to the room.** Daylight and shadows fall on the wall. A garment's photo is never tinted or covered.
4. **Colour comes from the clothes.** Four quiet tokens for everything else.
5. **The shop never waits for the show.** Price, sizes and buttons are ordinary page elements, ready before any 3D loads.

## Motion values

All in `src/scenes/rack/path.js` unless noted. Change them there; `tests/unit/rack.test.js` guards the limits.

| What you do | What answers | Value |
|---|---|---|
| Arrive | The closet's doors open, once | to 101°, 1600 ms (`src/sections/rack/Closet.module.css`) |
| Move the pointer over the closet | You lean round it | 7° sideways, 3° up and down (`src/scenes/closet/run-closet.js`) |
| Scroll it away | You walk up to it | 0.4 m nearer, doors 7° wider |
| Scroll | Air swings the clothes, front to back | 9° per screen per second, at most 17° |
| Bring a rail into view | Clothes glide forward and turn to face you | from 1.6 pieces back; done with the rail's top at 0.2 of the screen |
| Change eye level | The bar tilts in perspective | up to 5.5° |
| Slide the rail | Shoulders trail the hook | at most 3.5° |
| Stop | Everything comes to rest | under 0.05° and 0.4°/s, then drawing stops |
| Drag the garment (piece page) | It turns on its hanger | up to 38° each way (`hang-one.js`) |
| Press Front or Back (home and piece page) | It turns right round on its hook | about a second, no overshoot (`round.js`) |
| Drag it on the piece page, with a photo of its back | It turns right round and rests on a side | half a turn for 0.55 of the width, at most 286 px |
| Look closer | The cloth comes to you | 2.2×, no overshoot (`hang-one.js`) |
| Open the Shop menu | The kinds swing to rest, left to right | from 7°, 900 ms, 35 ms apart (`RackBar.module.css`) |
| Open a piece | Its photo carries over to the new page | 480 ms (`src/styles/base.css`) |

| Spring | Stiffness | Damping | Moves |
|---|---|---|---|
| Rail | 110 | critical | the whole rail |
| Cloth | 90 | 6.4 | shoulders, sideways |
| Hem | 46 | 5 | hem, after the shoulders |
| Tail | 36 | 5.2 | last of the hem, after the hem |
| Twist | 60 | 6 | wringing while it turns |
| Pitch | 58 | 5.6 | towards you and away |
| Flare | 34 | 5.2 | the hem's share of pitch |

## Front and back

A garment turns right round when its back was photographed. **Three demo pieces have a real pair:** the leather biker jacket
(first on the home page), the hooded shearling coat and the oxblood leather coat (first on *Coats & tailoring*). The other 30 show
their front only and have no switch, because a back is never made up. One more photo a piece gives any garment its
switch, with no code: see [PHOTO_GUIDE.md](PHOTO_GUIDE.md).

## The table

Bags, hats and belts stand round a stone top in a steel hoop, on three wires from the same ceiling. The table is its own
control and has no end. All in `src/scenes/table/ring.js` unless noted; `tests/unit/table.test.js` guards the limits.

| What you do | What answers | Value |
|---|---|---|
| Drag, flick or scroll sideways | It turns under your finger | rests on the nearest thing; a flick runs on, at most three |
| Click something behind | It comes round to the front, the short way | the rail's spring (110, critical) |
| Scroll to it | It turns its first thing to you; you see more of the top | from 1.2 seats back (`run-table.js`) |
| Move the pointer | The thing in front turns a little | up to 13° on the home page, 24° on its own |
| Press Add to Bag | It is picked up and set down | one push, no overshoot (`run-table.js`) |

A thing never turns edge-on, because one photo has one good side.

## The shoe wheel

The reference video's own screen: one shoe large in focus, the next climbing a big circle from the lower left, the last going over the
top. Places, sizes and tilts are measured from the video (`src/scenes/orbit/arc.js`, guarded by `tests/unit/orbit.test.js`).

| What you do | What answers | Value |
|---|---|---|
| Drag or flick the ridged wheel | The ridges stay under your finger and the shoes ride the circle | a sixth of the wheel's width a shoe |
| Click the wheel's left or right half, or use the arrow keys | One shoe back or on | the rail's spring (110, critical) |
| Drag the shoes, or scroll sideways | The same | about 0.7 of a shoe's width |
| Click a shoe beside it | It comes into focus; the one in focus opens its page | the short way round |
| Scroll to it | The first shoe rolls up into place | from 0.9 of a step back (`run-orbit.js`) |
| Press Add to Bag | A small hop | one push, no overshoot |

Vertical scroll always moves the page. There is no canvas: photos and CSS, the same on every device.

## Light

One window, on the left. Its slant follows the shop's own clock: high by day, long in the evening, a lamp at night and
before dawn. It is drawn on the wall by the WebGL layer (`src/scenes/room.js`); the wall's quiet shading underneath is CSS.

## Who sees what

| Visitor | Gets |
|---|---|
| Phone or desktop with a GPU | Cloth, window light, all the motion above |
| No WebGL, or too slow for it | The CSS rail and table, and the shoe wheel unchanged: same photos and perspective, simple swing; Look closer and Front \| Back still work |
| Reduced motion | Everything at rest; changes are instant |
| No JavaScript | A flat rail or shelf you scroll sideways, "Also on this rail", every piece with its own page |

## Measured

One laptop (Intel UHD graphics), Chrome, production build, 2026-12-28. **No real phone has been tested yet.**

**First photo on screen** (LCP; slow 4G, processor slowed 4×; target 2.2 s):

| Page | Phone | Desktop |
|---|---|---|
| Home | 1.2 s | 1.1 s |
| Collection | 1.5–1.9 s | 1.5–1.9 s |
| Piece | 1.1–2.0 s | 1.1–2.1 s |
| Visit | 0.7 s | 0.8 s |
| Bag, empty | 3.3 s | 3.3 s |

Home was measured three times on the final build (1.13–1.20 s on a phone); the others once or twice, some on a build an hour older. In earlier runs the very
first page a cold browser opened took 2.6–3.0 s. The empty bag misses the target: its suggestions only load once the browser knows the bag is empty.
Little moves while loading (CLS at most 0.010; 0.1 is the usual limit). With the processor slowed 4×, the home page is busy for another 1–3 s after
its photo shows, while the cloth goes to the graphics card.

**Scrolling** (five seconds of steady scroll, time between frames; 16.7 ms is 60 a second):

| | Typical | Slowest 5% | Worst |
|---|---|---|---|
| Desktop size | 12 ms | 18 ms | 24 ms |
| Phone size | 12 ms | 18 ms | 18 ms |
| Desktop size, processor slowed 4× | 12 ms | 24 ms | 49 ms |
| Phone size, processor slowed 4× | 12 ms | 18 ms | 36 ms |

This is one run. Earlier builds varied from run to run, with hitches of up to 309 ms in the slowed rows, so only a real
phone will settle it (roadmap 2).

**At rest:** 0 frames drawn in 2 seconds. **JavaScript:** home 147.2 KB of 150 KB (the closet's light loads after the page).

**Tests:** 200 browser tests and 516 unit tests pass. The browser suite runs on phone, desktop and phone without JavaScript.

## What to work on next

In order of what a shopper would notice most. New features and the colour direction have their own plan: [NEXT_LEVEL.md](NEXT_LEVEL.md).

| # | Work | Why | Needs |
|---|---|---|---|
| 1 | **Your own photos**, front and back, hanging, window on the left | Everything on screen is a stock stand-in | You: about 10 minutes a piece, with [PHOTO_GUIDE.md](PHOTO_GUIDE.md). Our side is built: `npm run photos`, and the Front \| Back switch ([ADR 0028](../decisions/0028-own-photos-and-all-the-way-round.md)) |
| 2 | **Test on real phones**, one cheap Android and one iPhone | Every number here is from a laptop | You: two phones and [PHONE_CHECK.md](../reports/device/PHONE_CHECK.md) |
| 3 | **A photo of your shopfront** | The visit page has a place for it, beside the address | You: one photo |
| 4 | ~~Checkout on the site~~ | Built ([ADR 0033](../decisions/0033-orders-on-the-site-and-one-backend.md), [0035](../decisions/0035-buy-on-the-site-first.md)) | Done |
| 5 | **Close-up photos** (collar, fabric, label) at 2400 px | "Look closer" is only as sharp as the photo | You, with the photos in 1 |
| 6 | **Search and size filter** | Not needed at 49 pieces; needed at about 100 | Us, plus a backend search field |
| 7 | **Short on-model clips** on the piece page | Shows fit and length, which a hanger can't | You: a 6-second clip a piece |
| 8 | **Tilt the phone** to move the light and cloth | A pleasant extra, and iPhones ask permission first, so last | Us |

Done since this list began: the bag and visit pages, and room in the home page's JavaScript
([ADR 0027](../decisions/0027-bar-bag-visit-and-orders-the-erp-can-take.md)).

Not planned, on purpose: scroll-locked camera scenes, background music, AI-made clothes, a walk-through 3D shop as the home (what opens it, [ADR 0042](../decisions/0042-people-in-the-clothes-open-the-home.md) or [0041](../decisions/0041-the-closet-hero.md), is one scene you turn, not a place you walk).
[ADR 0026](../decisions/0026-you-move-the-clothes-answer.md) says why for the scenes and the shop.
