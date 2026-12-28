# 0023: The Rack is the home, one rail per kind of garment, on coloured walls

- Status: Accepted. The coloured walls, tones, washes and drawn garments are superseded by [0024](0024-real-clothes-on-the-rack.md)
- Date: 2026-12-27
- Deciders: founder ("there is no color at all … put all over colors … premium feel, change whole color theme"; "the hanger
  should be in frontend, it's not some demo website"; "hoodie in one hanger, shirt in one, likewise"), engineering

## Context
Every design so far stood on near-white with one earth accent, and the Rack was a preview at `/rack` with mixed garments
on a single rail. The founder wants colour on every surface, the Rack as the real front page, and one kind per rail.

## Decision
- **Home.** Story `c-rack` (store data, ADR 0020) is Kalo Dhaago's home. `/rack` redirects there; it stays a preview for
  other stores. The Gallery and the Studio remain at `/gallery` and `/studio`.
- **One rail per kind** (`src/sections/rack/departments.js`): jackets, hoodies & knits, tees & polos, shirts, kurtas,
  saris & shawls, trousers, tailoring, dresses & skirts, sets. Empty kinds don't show. The rail with the store's hero
  piece comes first. Rails alternate sides. The kind is read from the piece's name until the backend sends one.
- **The tag sells.** It holds the product page's own Dock: live stock, sizes, Add to Bag, WhatsApp, plus the real photo
  on tall desktop screens.
- **Colour, still four tokens (law 2).** Kalo's are now blush `#fad9cf`, wine `#520825`, peacock `#076a64`, marigold
  `#f6a416`. Surfaces take a **tone** (`data-tone`, `src/styles/tokens.css`) that re-points `--ground`/`--ink` for all
  inside it. Leaf, brick and apricot are `color-mix(in oklch, …)` of two tokens: OKLCH passes through the hues between
  them, where sRGB would go grey. No fifth colour is stored or written.
- **Navbar and footer** use the `ink` tone in every store. Product pages take their department's `wash`.
- **Type:** Anek for the whole site on `c-rack` stores.
- **Law 1** (home is 3D: T2/T1/T0) is met by CSS perspective on every device, by the founder's choice. There is no
  WebGL tier to fall back from.
- **Footer line:** "Demo store" is dropped on `c-rack` stores at the founder's request. The line crediting the sample
  photos, with its link, stays for as long as they are used.

## Consequences
- Stronger walls change how a garment's colour is perceived, which ADR 0022 had avoided. The tag's photo and the piece
  page's photo carry the true colour.
- Tones are tuned for Kalo's tokens. A new store on the Rack needs its contrast checked (`tests/e2e/rack.spec.js` runs
  axe on home and one product page per wash).
- The garments on the rails are still drawings; cut-out photos in the same 1200 × 1500 frame replace them.
- The Gallery's stills were re-baked for the new colours.

## Evidence / verification
`tests/e2e/rack.spec.js`, `tests/unit/departments.test.js`. Not verified: a real phone.
