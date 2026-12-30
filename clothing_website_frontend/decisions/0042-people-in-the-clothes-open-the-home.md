# 0042: People in the shop's clothes open the home

- Status: Accepted; how long each person stays is now five seconds, round after round ([0043](0043-a-logo-and-an-address-for-everything.md)), and a sun stands where the name did ([0044](0044-the-opening-sells.md)). Amends [0041](0041-the-closet-hero.md) (the closet is now what a shop without such photos gets), [0026](0026-you-move-the-clothes-answer.md) (one round moves by itself, with a stop button) and law 3 (one gradient, haze).
- Date: 2026-12-30
- Deciders: founder ("lets create a theme good 3d motion animation", with a film of people in puffer jackets standing in a line; "your free will", "absolutely phenomenal to watch"), engineering

## Context
The closet was well made but showed furniture first. The founder didn't like it as the opening and showed what they meant: people wearing the clothes, large, in depth, moving.
Fashion is bought by seeing it on somebody. The shop had only photos of garments alone.

## Decision
- **A line of people stands in a wedge**, one right in front of you, the rest behind to both sides, before the shop's name in solid letters and three rows of hills in haze.
  You stand low, as at the end of a runway, so whoever comes up grows tall.
- **The room takes its colour from the clothes** (law 2). Hills, floor, name and bar are shares of one colour, that of the piece in front, mixed into the store's ground.
  It is darkened until the name reads 3:1 and the text 7:1 on it (`toneOf`). When the next one walks up, the new colour runs through the name letter by letter, each rising and turning as it passes.
- **Arrows, a drag, a click, the keys or the pointer move it.** By itself it goes round once, 3.6 s for each person, then stands still and nothing is drawn. A stop button is always there (WCAG 2.2.2); touching anything stops it.
  With reduced motion nobody walks.
- **Two drawings of one set of numbers** (`src/scenes/looks/plan.js`), as in 0041: CSS 3D from the server, there on the first paint and without JavaScript, and what you click; three.js over it where there is a GPU, for the letters' depth, the bodies' roundness, long shadows and reflections.
- **People and garments keep their own pixels** (laws 4 and 7): unlit, untinted, only cut out. They walk as whole photographs. Nothing about a person is altered or made.
- **It needs five products with a `worn` photo.** With fewer, the home opens on the closet. Whoever stands in the line isn't hung on a rail too.
- **The demo's seven people** are posed models from Pixabay and Unsplash under their licences, none marked as AI-made, credited on `/credits`; no candid photos of strangers. `scripts/samples/worn.json` and `worn.py`.
- The one gradient is the haze where the hills meet the floor.
- `/rack` on a demo store shows the home as a shop without photos of people gets it.

## Consequences
- A real shop needs its own photos of people in its own clothes, with their consent. The backend has no place for them yet ([CHANGES_FOR_BACKEND.md](../CHANGES_FOR_BACKEND.md), change 8), so a real shop opens on the closet until then.
- Prices and names in the line are demo data.

## Evidence
`tests/unit/looks.test.js`, `tests/e2e/looks.spec.js`; the closet's own tests run on `/rack`. Not yet looked at on a real phone.
