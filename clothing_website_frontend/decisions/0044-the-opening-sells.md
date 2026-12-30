# 0044: The opening sells

- Status: Accepted. Amends [0042](0042-people-in-the-clothes-open-the-home.md) (what stands behind the people, and beside them) and [0043](0043-a-logo-and-an-address-for-everything.md) (the mark).
- Date: 2026-12-30
- Deciders: founder ("remove Closet Nepal from the background of the hero", "what's that hanger … create a logo professional, unique", "remove visit the shop and returns within 7 days", "make a psychological attraction"), engineering

## Context
The shop's name stood four metres high behind the people while the bar above said it again. Nothing on the first screen said why you would want what they wear, and the first promise was how to send it back.
The hanger could have been any clothes shop's mark.

## Decision
- **A sun rises behind whoever is in front**, in a share of their own clothes' colour. It rings the head and shoulders, so that is where the eye goes. While the next one walks up it sets behind the hills and rises again in the new colour. It replaces the name in solid letters.
- **The people stand on the right; why and how stand on the left**: one line about the shopper, not the shop ("Be the one they look at.", or the shop's own `coverLine`), what the one in front wears, its price, and one filled button, "Make it yours". On a phone the line is over them and the rest under their feet.
- **What pulls is true.** "Only 3 left in S" is the shop's stock this minute; with plenty, or when it isn't known, nothing is said. No countdowns, no made-up viewers, no "hurry" (banned copy): in a small market one caught lie costs more than it sells.
- **The first facts are the ones that take the worry out of buying**: cash on delivery, at your door in 1–2 days, open now. The return window is no selling line; it is on `/delivery`, linked from the foot of every page, because a buyer must be able to find it before paying.
- **"Visit" is out of the bar and the opening.** The page stays, linked from the foot of every page.
- **The mark is C and N as one sign**: the C a crescent, the moon of Nepal's flag; the N two peaks, thick and thin as fashion lettering is. With it the name is in spaced capitals. Files: `brand/closet-nepal/`.

## Consequences
- The opening no longer loads or draws letters: less to do on the first screen.
- Those who have gone by leave sooner on a wide screen, so nobody stands on the words.
- A shop without enough photos of people still opens on the closet between the two words of its name.

## Evidence
`tests/unit/looks.test.js`, `tests/e2e/looks.spec.js`, `tests/e2e/shop-pages.spec.js`. Whether it sells more is not measured. Not yet looked at on a real phone.
