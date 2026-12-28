# 0022: The Rack — a clothing rail in perspective with a swing tag

- Status: Accepted; the page around the rail is now [ADR 0023](0023-rack-home-and-colour.md) (home, one rail per kind, buying from the tag)
- Date: 2026-12-27
- Deciders: founder (brief for a branded clothing-rack storefront with a reference video; then "do not change the current
  technology stack if not needed critically"), engineering

## Context
The founder wants a clothing-rack storefront that beats a reference site: realistic rail physics, calm retail
minimalism, one design any store can wear. The brief named TypeScript, Tailwind and GSAP; the founder then asked to
keep the current stack. No garment in the fixtures has a cut-out photo yet.

## Decision
- **Stack unchanged.** JavaScript, CSS modules, server components. The rail needs two springs, so they are written here
  (`src/scenes/rack/path.js`, unit-tested) rather than adding a package.
- **CSS perspective, not WebGL.** Garments are flat images on hangers; DOM links keep them focusable and shoppable.
  Every hook sits on one line to one vanishing point at the garment's own scale. CSS owns the geometry; the engine only
  writes `--s --turn --sway --part` per garment, so the server's first frame is the rail at rest and nothing shifts.
- **The swing tag** carries what a real one does: name, colour, price with VAT and COD, sizes, and the link. It hangs
  beside the garment (under it on phones), never over the front one.
- **Motion:** critically damped rail, so no overshoot; cloth trails its hook and swings to rest, capped at 3.5°. Vertical
  swipes always scroll the page. Nothing is pinned (founder's choice in ADR 0021). The loop stops at rest.
- **Placeholders are drawings:** 13 pattern drawings chosen from the piece's name, in its real dye colour, labelled as
  drawings on desktop. They share the frame cut-out photos will use (1200 × 1500, hook at 600, 90). Law 7 holds:
  nothing generated.
- **Law 3 exception, one gradient:** a soft pool of daylight on the wall in `Rail.module.css`. `forbid.mjs` allows
  the gradient rule for that file only; glass, glow, other shadows and radii stay rejected.
- **Pieces** come from the catalogue: the store's hero piece, then one from each collection in turn, up to eight.
- **Fallbacks (law 8):** no JS gives a flat rail scrolled sideways with every tag showing (`@media (scripting: none)`).
  Reduced motion swaps pieces at once with no sway. There is no WebGL to lose.

## Consequences
- Real cut-outs (transparent, same frame, tagged by colour) are needed before this can be a store's home.
- Law 1 says home is 3D (T2/T1/T0). The Rack is CSS 3D, so making it a home (R5) needs that law read or amended first.
- A fourth home design now exists. R5 decides which older ones to delete.

## Evidence / verification
`tests/unit/rack.test.js`, `tests/e2e/rack.spec.js`. Font sizes: `research/fonts/anek.md`. Not yet measured: frame rate
on a real mid-range Android phone.
