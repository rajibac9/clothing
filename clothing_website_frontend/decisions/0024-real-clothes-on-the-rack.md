# 0024: Real clothes on the Rack: cut-out photos hung as cloth, on one calm wall

- Status: Accepted. Supersedes the coloured walls, tones, washes and drawn garments of [0023](0023-rack-home-and-colour.md);
  its rails, order of kinds and home story stay. Extends [0018](0018-stock-demo-photos.md) with a second photo source.
- Date: 2026-12-27
- Deciders: founder ("remove the color to distinguish section"; "sticker type jacket in the hanger"; "make it like 3d
  website that hanger and clothes feel too real … use color but not like this"; "images of the clothes should be real, i
  will provide them later on, use real images from web now similar to the provided video"), engineering

## Context
A colour per section and drawn garments read as a children's book, not a shop. In the reference film the room is quiet,
the steel is thin and dark, and all the colour comes from photographed clothes.

## Decision
- **Garments are photographs.** Each hung piece is a real photo of a real garment, background removed, on the hanger it
  was shot on. Code adds only a steel hook and the shadow. No garment is generated or redrawn (law 7). The drawings are deleted.
- **One frame for every cut-out:** 1200 × 1500, transparent, the bar at (600, 90), which is 6% down. A 600 px copy
  serves the queue; a ~2 KB shadow image goes with it. `scripts/samples/hang.py` builds all three from
  `scripts/samples/hanging.json`. A piece with no cut-out is a link beside its rail; a rail with no cut-outs at all
  shows photo prints clipped to the bar.
- **Real cloth where there is a GPU** (`src/scenes/rack/cloth.js`): the same photos on a curved mesh. The hem trails and
  twists, garments shade the wall and each other, and the bar passes through the hooks. It is WebGL2 with no library: two
  small shaders against ~120 KB of three.js. It is laid exactly over the CSS rail, which stays as hit area and fallback.
  Rails out of view hold no textures.
- **Who gets the CSS rail instead:** reduced motion, Save-Data, no WebGL, software WebGL, a lost context, or a device that
  misses 45 ms for about 24 frames. Same picture at rest, same buttons.
- **One wall.** No section has its own colour. Kalo's four tokens: ground `#e2e3de`, ink `#161d1a`, stone `#1f4d3d`
  (WhatsApp button, footer), earth `#c8452b` (the current knot, a hairline). `data-tone="ink"` is the only tone left.
- **Product and collection pages** hang the same cut-out on the same bar with the same soft shadow.
- **Gradients (law 3):** only in `Rail.module.css`, and only for light: daylight on the wall and the round of the bar.
- **Photo sources:** Pixabay (0018) and now Unsplash, whose licence allows free commercial use and modification. Every
  photo is credited on `/credits` with author, page and licence. Readable brand labels were blurred; pieces with visible logos weren't used.

## Consequences
- **Law 4.** The photo's own pixels are never lit, tinted or filtered. A garment does cast a soft shadow on the one
  hanging behind it, as clothes on a rail do. The front garment, the one for sale, is never shaded.
- The stand-ins are not the store's stock. They must be replaced before a real order is taken.
- The store's own photos need: front-on, on a hanger, plain background, whole garment in frame, no hands. `hang.py` does the
  rest, but someone must check each edge by eye.
- 13 demo pieces with no usable hanger photo left Kalo's catalogue, and the "sets" rail with them.
- The Gallery (`/gallery`) shows these cut-outs in its frames. A framed photograph would suit it better.
- `hang.py` needs Python with rembg, OpenCV and pymatting on the machine that runs it. Nothing is added to the site.

## Evidence / verification
`tests/unit/hang.test.js`, `tests/unit/rack.test.js`, `tests/e2e/rack.spec.js`. 

Measured 2026-12-27 in desktop Chrome with a GPU, processor slowed 4×, six steps on the jackets rail:

| | Frame p50 / p95 / worst | LCP (local server) | Downloaded at rest |
|---|---|---|---|
| Desktop 1440 × 900 | 8 / 8.2 / 16.7 ms | 0.8 s | 965 KB |
| Phone 390 × 780, 3× | 8 / 8.1 / 24 ms | 0.2 s | 963 KB |

A sharper photo goes to the GPU only when the rail is still; uploading it mid-step cost one 183 ms frame.
Not verified: a real phone, or a slow network.
