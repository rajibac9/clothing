# 0043: A logo, and an address for everything

- Status: Accepted; the mark itself is now another ([0044](0044-the-opening-sells.md)). Amends [0042](0042-people-in-the-clothes-open-the-home.md) (how long each person stays, for how long they go on), [0041](0041-the-closet-hero.md) (the bar and its bag, the shop's name in Nepali, the footer's links), [0029](0029-front-and-back-you-can-see.md) (where Front | Back is) and [0026](0026-you-move-the-clothes-answer.md) (what the kinds link to).
- Date: 2026-12-30
- Deciders: founder ("create a good logo", "the green colour in the top navbar does not look good", "write it in english", "everyone should watch this for 5 seconds", "remove this # everywhere", "before production make everything look professional, every single small detail"), engineering

## Context
The shop had a name but no mark. Its green filled the facts line, the bag, the buttons and the footer, and fought with the colour the room takes from the clothes.
A kind of clothes was a place on the home page (`/#jackets`): ugly to share, impossible for Google to list, and pieces without a cut-out photo were a line of small links beside the rail.

## Decision
- **The mark is a clothes hanger whose shoulders are a snow peak**: closet, and Nepal. One colour, one path, still clear at 16 px. It is the shop's own data, `brand.mark`: one SVG path on a 64 × 64 board, checked to be a path and nothing else, drawn in the colour of the text beside it (`src/ui/Mark.jsx`).
  It is in the bar, the kinds that stay on top, the footer and the browser's tab. A shop without one shows its name alone and its first letter in the tab. Files for print and social media: `brand/closet-nepal/`.
- **Graphite instead of green** (`stone` in the shop's data). The clothes are the only colour. The bag is an icon, a word and a number, not a painted block.
- **The shop's name is in English everywhere.** `nameNe` stays possible in the data and is still told to search engines; no bar or footer shows it.
- **Each person stands in front for five seconds**, counted from when they have walked up, then the next comes, round after round, until the shopper uses the arrows, a drag, a key or the stop button (WCAG 2.2.2). Nobody walks away from under a pointer that is on their name. Nothing is drawn while they stand.
  A page you come back to starts with whoever stood in front. The opening fills the first screen; the kinds follow under it.
- **No address has a "#".** Every kind has its own page, `/shop/jackets`, everything is at `/shop`, and delivery, paying and returns are at `/delivery`. On the home, a link to a kind scrolls to its rail and leaves the address alone (`data-rail`, `src/ui/CleanLinks.jsx`); without JavaScript it opens the page. An old address with a "#" still lands in the right place and is tidied.
- **The shop's pages hang the clothes in rows on steel bars** (`Hung.jsx`), shoes and bags on a shelf, somebody wearing a piece under the bar, and an empty hanger where a photo is still to come. No boxes: not a card grid.
- **Front | Back is two words on the line over the name**, underlined on the side you see. Its place no longer depends on the order the styles load in.
- **An address no shop page has** answers a real 404 with the shop's mark and the way back. It isn't inside the shop's own frame: a page built ahead can't answer 404 (tried; the built site said 200).

## Consequences
- Google can list each kind of clothes. A real shop's kinds come from its own stock; one with nothing in it has no page.
- A real shop's mark needs a place in its settings ([CHANGES_FOR_BACKEND.md](../CHANGES_FOR_BACKEND.md), change 9). Until then it shows its name alone.
- When a shop's colours change, bake its Gallery pictures again (`npm run gallery:bake`).

## Evidence
`tests/e2e/shop-pages.spec.js`, `looks.spec.js`, `turn-round.spec.js`; `tests/unit/world-schema.test.js`. Not yet looked at on a real phone.
