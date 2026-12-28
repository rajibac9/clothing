# 0019: Build a scenario A "Gallery" demo beside B, on its own route

- Status: Accepted (demo only; does not replace ADR 0009). **Amended by [0020](0020-home-story-per-store.md):** the
  Gallery is now a home story a store can choose (kalo-dhaago's fixture home), with a T0 tier of baked stills; the
  font moved from next/font to a self-hosted file preloaded only where the Gallery renders.
- Date: 2026-12-21
- Deciders: founder ("i want a premium design 3d website, can we go for scenario A … provide me demo firstly"),
  engineering

## Context
ADR 0009 chose scenario B (The Shutter) and froze A on paper. After seeing B running with sample photos, the founder
found it too plain to sell to shop owners and asked for a premium 3D demo of scenario A before deciding further. They
named two reference sites (a scroll-scrubbed coffee story and a three.js product configurator) as sources of technique,
not as designs to copy: "not cheap, not too fancy, somewhere in the middle".

## Decision
- Build A as a **demo at `/gallery`**, beside the live home (B). B's code, routes and tests are untouched. The page is
  `noindex`.
- **Real-time three.js room** (research/deps/three.md, pinned 0.187.0; no react-three-fiber): lime-plaster wall with
  Newari arched niches and sal arch rings, Patan-brick pilasters and floor, timber lintel, joisted ceiling, one pale
  plinth per bay. One raking key from the left (24° up, 50° to the wall; A CHARTER §5) with soft shadow maps, a quiet
  neutral fill. All colours come from the store's four tokens (law 2). Built from code: no models, no generated assets
  (law 7), so nothing needs an approved Bible row to ship.
- **Garments stay DOM `<img>`** (ADR 0007, law 4). The room projects each print's four corners and the page pins the
  `<img>` onto them with one CSS `matrix3d` (`src/scenes/gallery/pin.js`). The canvas never draws a garment. A print is
  hidden before the camera sees it so side-on that the niche's ring would have to cover it.
- **Type is never over the room or a print.** The opening is editorial type on paper with the room seen through an
  arch-shaped window (`clip-path`, set per frame), which opens to full screen only after the type has gone. The ending
  reverses it: the room closes into an arch above the closing line.
- **Walk grammar:** hold each bay square-on (the print a true rectangle), step back and look ahead while walking to the
  next. Proximity scroll-snap lands on each bay. Reduced motion: the camera cuts between framings, no travel.
- **On-model films** (added 2026-12-21): a piece with `media.clipUrl` gets a 5 s, silent, 720×1080 MP4 in its frame.
  The clip ends on the piece's photo (for demo samples the photo *is* the clip's last frame, so a stock film never
  sits beside a photo of a different garment). It is loaded when the bay before it is held, plays once each time its
  bay is held, fades in over the identical still and rests on it when done. 5 s means no pause control is needed
  (WCAG 2.2.2), and none would fit beside a 546 px print on a 390 px phone. Reduced motion never loads or plays it;
  no-JS, no-WebGL and Save-Data never fetch it (the HTML has no `src`). Crop and compression only: no filter touches
  the garment (law 4). Owner field: `Product.metadata.storefront.media.clip_url` (BACKEND_INTEGRATION §6).
- **Commerce stays the existing Dock** (law 5). Phone: the 182 px dock is the plinth face, under a 546 px print
  (product rule). Desktop: a wall label in the left third (number, collection, photo credit, then the dock).
- **Fallbacks (law 8):** the server renders a complete stacked page (hero, one bay per piece with photo and dock,
  closing line). No JS, no WebGL, Save-Data or 2G, or a failed chunk load leave it as is. The 3D chunk loads only after
  the page is interactive.
- **Tiers:** T2 (desktop): shadow map 4096, DPR ≤ 2. T1 (coarse pointer, ≤ 4 cores or ≤ 4 GB): shadow map 2048,
  DPR ≤ 1.5. Renders only when the scroll moves.
- **Types:** three ships no `.d.ts`; `@types/three` pulls physics and tween runtimes in as dependencies, so it was not
  adopted. A one-line `declare module "three"` shim (`src/types/three.d.ts`) and `maxNodeModuleJsDepth: 0` keep `tsc`
  out of three's build.

## Consequences
- The founder can compare A and B side by side on the same stores and data.
- If A is chosen, home can switch to it. Before then: a Scene Charter pass for the 3D room (this demo follows A's
  CHARTER but has no approved Bible), T0 baked plates for law 1 on home, and NE copy review. The display face is
  Newsreader 400 (22.5 KB, `/gallery` only; research/fonts/newsreader.md); Nepali uses the installed serif Devanagari.
- CLAUDE.md's "A is frozen" still holds for generated assets and spend. This demo uses neither.
- Two story engines now live in `src/scenes/` (B's CSS-timeline walk, A's three.js room). Shared pieces are only the
  Dock and the data layer.

## Evidence / verification
- Unit: `tests/unit/gallery.test.js` checks framing maths (phone print ≥ 546 px and above the dock; neighbours off
  screen during a hold; type gone before the window widens; reduced-motion cuts) and the pin transform.
- E2E: `tests/e2e/gallery.spec.js` checks that no-JS is stacked and shoppable (axe clean), and that with WebGL each
  held bay's print is on screen, the dock is visible, and the dock never overlaps the print.
- Screens: `reports/visual/gallery/` (desktop 1440×900, phone 390×780; hero, walk-in, holds, transit, ending).
- 3D chunk size: research/deps/three.md, "Measured".
- Real phones: not yet; protocol in `reports/device/PHONE_CHECK.md` (Part A).
- Films: `coat-walk.mp4` 318 KB and `dress-turn.mp4` 638 KB (kalo-dhaago bays 3 and 5); each is fetched only when
  the walk reaches the bay before it. E2E: plays once on arrival and rests on its still, warmed one bay ahead, rewound
  on leaving, never loaded under reduced motion, never fetched without JS. Screens: `reports/visual/gallery/film-*`.
