# 0020: A store's home story is store data; the Gallery gets a T0 tier and becomes kalo-dhaago's home

- Status: Accepted
- Date: 2026-12-21
- Deciders: founder ("Move the gallery to the home page"; chose "Per store, as data"), engineering
- Amends: [0009](0009-build-scenario-b-shutter.md) (B is no longer the only home), [0019](0019-scenario-a-gallery-demo.md)
  (the Gallery leaves demo-only status)

## Context
The founder asked to move the Gallery (ADR 0019) to the home page. As built, that collided with three rules:

1. **Law 1**: home is 3D on every device, with T0 baked plates. The Gallery had no T0. Without JS or WebGL it was a plain
   stacked page with no room.
2. **ADR 0009 / CLAUDE.md**: we build B, and A is frozen on paper.
3. **The Template Test** compares two stores' homes and B's e2e runs on kalo-dhaago. Swapping every home would remove
   the scenario being tested.

The founder picked the lawful option: make the home story a store setting, give the Gallery a T0 tier first, keep both
scenarios live.

## Decision
- **The story is store data.** `world.story` already comes from `Tenant.settings.fashion_space.story` (ERP map
  default `"b-shutter"`). `STORIES` now holds `"b-shutter"` and `"a-gallery"` (`src/worlds/schema.js`). Home
  (`src/app/[site]/page.jsx`) renders the Gallery for `"a-gallery"` stores that have at least one photographed piece,
  else the Shutter. Onboarding a Gallery store needs no code (CLAUDE.md "owner-changeable things are data"). For
  `"a-gallery"` stores, `/gallery` redirects to `/`. Shutter stores keep `/gallery` as a demo.
- **Fixtures:** kalo-dhaago's story is `"a-gallery"`, tana-bana's stays `"b-shutter"`.
- **T0 for the Gallery (law 1).** `scripts/gallery-bake.mjs` (`npm run gallery:bake`) renders the store's real room in
  headless Chrome with the same `room.js` the live walk uses. Square-on to one niche per photo shape, the print area left
  as an empty mount. Two variants: phone 900×1500 and desk 1760×1600, AVIF q50 plus WebP q72, about 15/31 KB AVIF per
  shape. The bake writes `public/assets/gallery/<host>/manifest.json` with each mount's exact rectangle as fractions of
  the still. `src/scenes/gallery/t0.js` validates it. The server reader is `src/lib/gallery-t0.js`. A manifest for
  another host or other colour tokens is ignored, and the page falls back to stacked until the bake is rerun.
- **T0 layout** (no JS, `GalleryWalk` + CSS): each bay with a still is one 100svh screen. The still is scaled so its
  mount is exactly the photo box (still height = print height / frame.h), and the real `<img>` sits on the mount. The
  photo is never covered or tinted (law 4), and the dock or wall label sits beside or below it. The print box uses
  the live walk's framing: phone 70% tall above the 182 px dock, desktop 72% at 66% across. The opening looks at the
  first niche through an arch (`clip-path`), beside the type. Proximity snap per bay.
- **Going live keeps your place.** If a T0 bay is on screen when the room is ready, the walk opens held on that bay.
- **The font follows the Gallery.** Newsreader 400 Latin is self-hosted (`public/assets/fonts/`) with `@font-face` in
  the Gallery's CSS module. `react-dom` `preload()` is called from `GalleryWalk`, so only pages that render the Gallery
  preload it. With `next/font` the preload had spread to every page sharing the home's CSS chunk (piece pages included).
- **Tests.** `:3130` serves a second build (`.next-shutter`, `DEV_STORY_OVERRIDE=b-shutter`, fixtures driver only) so
  B's specs and the Template Test still run on kalo-dhaago unchanged. Home is prerendered, so the story is fixed at
  build, not at start. `:3132` serves the normal build, where kalo's home is the Gallery (`gallery.spec.js`). Run
  `npm run build:e2e && npm run test:e2e`. Playwright is capped at 6 workers. More starved the three servers into
  timeouts.

## Consequences
- Both scenarios stay live and comparable on real stores. B's code paths are unchanged.
- Home route bundles both stories. Measured on the production build (gzip): home JS 143.2 KB for both stores (was
  139.9 KB on the Shutter home; the Gallery island is in the route's client manifest), CSS 8.7 KB. Both within the
  150 KB budget. Kalo's first T0 screen adds about 15 KB still (phone AVIF), 65 + 39 KB for the first two photos, and
  22.5 KB font: about 305 KB in all, under the 450 KB T0 budget.
- A store that changes its colours or adds a new photo shape needs a rebake. Until then the affected bays show stacked,
  never a mismatched room.
- **Wide photos on phones (found and fixed 2026-12-22).** The phone print used to be width-limited (`0.94 × width /
  aspect`), so photos wider than about 2:3 printed under 546 px (the 4:5 suit at 458 px), in T0 and live alike.
  The live e2e had only checked 2:3 bays. Now the Gallery applies DESIGN_SYSTEM §4 "Wide garments" through one pure
  function, `phonePrint()` in `src/scenes/gallery/path.js`:
  - up to 0.67 (what fits 94vw at 546 px), the photo prints whole;
  - wider, it is cropped, centred, at most 6% a side, and may use the full width when needed;
  - over 0.80, it doesn't hang (`hangs()`, applied in `galleryPieces`); the piece still sells from its collection and
    its own page.

  The same shape drives the T0 CSS (`--pa`, `--pcap`), the live print element and the room's frame geometry
  (`frameAspects`; the room rebuilds if the screen crosses the phone / desktop line), and the phone stills (rebaked).
  Desktop always prints whole. Measured on 390×780: the suit prints 384×546 in T0 and live. Unit tests cover every
  fixture shape plus the edges (0.67, 0.80). The e2e asserts ≥ 546 px for every T0 bay and the suit's live bay.
  Home JS after the fix: 143.5 KB gz.
- No generated assets: the stills are renders of the code-built room. No Bible row needed (law 7, CLAUDE.md).
