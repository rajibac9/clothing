# 0041: The Rack's home opens with a closet, and the shop's name stands at both ends

- Status: Accepted (the bar, its bag and the footer's links: [0043](0043-a-logo-and-an-address-for-everything.md)); since [0042](0042-people-in-the-clothes-open-the-home.md) the closet opens the home only of a shop without photos of people in its clothes. The bar and footer stand. Amends [0026](0026-you-move-the-clothes-answer.md) (one thing now moves once on arrival, and the home has a three.js scene) and [0027](0027-bar-bag-visit-and-orders-the-erp-can-take.md) (the bar).
- Date: 2026-12-29
- Deciders: founder ("navbar footer and hero section ... catches eye of the customer and the hero section should be of 3d", "a nepal retail shop name closet nepal"), engineering

## Context
The Rack's home began straight at its first rail: good for selling, but a new visitor saw one jacket and no shop. The bar and footer were plain lists of links.
The sample shop is renamed from Kalo Dhaago to **Closet Nepal**, whose name says what to build.

## Decision
- **A closet stands open between the two words of the shop's name.** It has lattice doors after the slanting weave of a Newar window, and a carved crown. It holds the shop's
  own stock: one garment of each kind on the bar, shoes on its floor, bags on its shelf. Drag, arrows, keys or a click bring the next garment out to you, with its price. The rest of the home is unchanged below it.
- **Two drawings of one set of numbers** (`src/scenes/closet/plan.js`). The server sends the closet in CSS 3D, so it is there on the first paint, on every device, without JavaScript, and it is what you click.
  Where there is a real GPU, `closet-gl.js` (three.js) draws the same closet with wood, light and shadows over it, after the page is idle. Not on Save-Data or 2G.
- **Garments keep their own pixels.** Their photos are unlit in the scene; they cast shadows and receive none (laws 4 and 7). Only the furniture is made by code.
- **The doors open once, on arrival** (1600 ms, the threshold). Nothing else moves by itself, and at rest nothing is drawn. The page's scroll is never held.
- **Every shop gets it from its own data.** A shop with fewer than three cut-out garments opens on its first rail as before. The name is sized from the font's letter widths (`src/lib/letters.js`), so a long name fits too.
- **The bar** (`RackBar.jsx`): on the home, one painted line with cash on delivery, returns and whether the shop is open (a product page needs its whole first screen for the garment and Buy now, so not there); then the name, Shop with its own two small doors, the first kinds by name, and the bag as the one painted block.
  Over the closet the bar says the name in Nepali, because English is already on the wall.
- **The footer** (`RackFooter.jsx`): the steel bar again, with an empty hanger for each kind; the shop, asking, buying, who sells; and the name as wide as the page.
- The Shutter's and the Gallery's bar and footer are unchanged (`SiteBar.jsx`, `SiteFooter.jsx`).

## Consequences
- The first rail is now the second screen. "Shop the closet", the kinds in the bar and the kinds row lead there in one tap.
- What the bar says must be true: it shows only what the shop's data holds.
- A shop's Nepali name is data; the spelling is the owner's to confirm.

## Evidence
`tests/unit/closet.test.js`, `tests/e2e/closet.spec.js`, `rack.spec.js`, `bar-bag-visit.spec.js`. Not yet looked at on a real phone.
