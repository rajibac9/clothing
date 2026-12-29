# Shopping experiences and colour: what others shipped, and what fits here

Checked 2026-12-28. Labels: **[seen]** = I opened the live site in a browser that day; **[read]** = I read the page through a text extractor;
**[snippet]** = search excerpt only, not opened; **[measured]** = I ran the numbers. Effort: S = up to 2 days, M = about a week, L = more (my estimates).

## Ranked list

| # | Pattern | Seen at | Rule touched | Effort | Verdict |
|---|---|---|---|---|---|
| 1 | Outfit line-up: tiny full looks, tap one, pieces listed as text | Bécane Paris | none, if stills not video | M | **Adapt**: strongest "shop floor" idea found, and it fills the missing "goes with" |
| 2 | Shop by colour: family chips, then the shades in stock | Colorful Standard, Kettlewell | none (dye hex is product data) | S-M | **Adopt**: most colour for least risk, and it is a real filter |
| 3 | The wall takes a little of the dye of the piece in focus | Codrops demo (not found on a live fashion shop) | Law 2 needs a small ADR | S-M | **Adapt**: the honest way to be "more colourful"; flat, capped mix |
| 4 | Dyed ink: brand colour replaces black for type and buttons | Raw Mango | none (change token values) | S | **Adopt**: store data only |
| 5 | See more / see bigger: a density switch | Zara, Colorful Standard | no-card-grid rule, if done as rail zoom | M | **Adapt**: useful only if clearly labelled |
| 6 | Sibling pieces and "shop the look" as thumbnails by the title | Bécane | none | S | **Adopt** with #1 |
| 7 | Size as visible buttons, sold-out shown, nothing preselected | Baymard | already the house way | S (audit) | **Adopt** (check only) |
| 8 | Every colour visible, row scrolls with last swatch cut | Baymard | none | S | **Adopt** |
| 9 | Festival edit: one named, dated set of real pieces | Suta, Kathmandu Post evidence | none if data-driven | S-M | **Adapt** |
| 10 | Woven-band accent from a photographed cloth the shop sells | no good live example found | Laws 3 and 7 | S | **Adapt later**: only with a real scan |
| 11 | Flat bright tiles behind category cut-outs | Telfar | "no colour per section" | S | **Skip** the tiles, keep the lesson |
| 12 | 360-degree people video looks | Bécane | performance budget | L | **Skip**: 49 MB |
| 13 | Interface that rebuilds itself by AI intent | Brunello Cucinelli | glass, server, privacy | L | **Skip** |
| 14 | Paged home that does not scroll; hidden price | Zara | scroll and commerce rules | - | **Skip** |
| 15 | Image hotspots | many | law 4 (overlay) | M | **Skip**: list pieces beside the picture instead |

---

## 1. Which fashion sites make browsing feel like a shop, and what is the interaction?

### Takeaway
The best live match is Bécane Paris: a line of small, complete outfits, tap one to walk up to it, then its pieces are listed. Everything it needs except
"which pieces go together" already exists here.

### Findings

**1. Outfit line-up: Bécane Paris [seen]** <https://www.becaneparis.com/>
- Awwwards Site of the Day 26 Jan 2026 and Developer Award; the jury's lowest mark was usability, 7.06 [snippet] <https://www.awwwards.com/sites/becane-paris>
- Desktop: 11 cut-out people about 110 px tall stand in one row on a flat grey page. Phone: the same people stand in a ring. No text on them.
- Tap one: it grows to full height, the neighbours stay at the sides, very pale. Heading "LOOK 04 / 11, THE WARRIOR", the model's height, the size worn per piece
  ("JACKET M, PANT M"), and the look's pieces at the bottom, each a thumbnail, a name and VIEW. Phone: the bottom bar reads "2 PRODUCTS / VIEW".
  Each look has its own URL (`/looks/heroines-drop/the-warrior`).
- Tap a piece: a piece page with a "SHOP THE LOOK" thumbnail pair by the title and a previous/next strip "PRODUCTS 05/14".
- Built with Next, TypeScript, three.js, Motion, Sanity, Shopify, per a developer who worked on it [snippet] <https://www.julesmesnil.fr/project/becane>
- **Negative [measured]:** the phone-size home had transferred about 49 MB after some 5 s; the biggest files are looping MP4s of about 5 MB each, one per look.
  Copy the interaction, not the medium. The size options on the piece page also looked very small and pale.
- Fit: the row of small outfits is a rail seen from across the room. Use existing cut-outs hung together (top over bottom), as stills. Neighbours should be
  smaller, **not faded**: fading a garment comes close to the "never filtered" rule.
- Needs: a list of pieces per look (store data; backend ask). Until then a hand-made list in the world data. Works without JavaScript as links to look pages.
- Verdict **adapt, M**: gives "goes with", an overview of the shop and a shareable look page in one feature.

**6. Shop the look by the title [seen]** (same site)
- Two 30 px thumbnails beside the title jump between the jacket and the trousers of that outfit. Make them 44 px and name them here. **Adopt, S**, once looks exist.

**5. See more / see bigger**
- Zara: small grey numerals under "VIEW" set columns (1 or 2 women, 1 or 3 men, 2 or 3 in search) [read, Aug 2026] <https://typenorm.com/articles/zara-ux-teardown>
- Student test, 12 people under 25: 10 preferred the four-picture grid, 2 the thumbnails, 0 the one-picture default; half needed 10-29 s to find the control [read]
  <https://devikakool.webflow.io/project/app-store-case-study> (small and informal, but matches the teardown's complaint).
- Colorful Standard has two density icons plus a "MODEL" on/off switch (garment alone or worn) [seen] <https://colorfulstandard.com/collections/all>
- Gentle Monster also has a model/product switch, and phone users can slide through an item's photos in the list [read, reviewer]
  <https://stroem.digital/journal/gentle-monster-digital-retail-from-a-brand-that-doesn-t-need-to-try-but-probably-should-anyway>
- Fit: as a zoom of the rail ("Step back / Step closer", two states, text buttons), it breaks no rule; as a card grid it does. Matters more once a shop has 200+ pieces.
- Verdict **adapt, M**: only with a clear label.

**13. Brunello Cucinelli, AI-assembled shop [read]** <https://www.makemepulse.com/case-study/brunello-cucinelli-ai-shopping-experience>
- No fixed pages; over 30 blocks are re-arranged live by detected intent; a prompt bar instead of a chatbot; frosted glass look. Site of the Day 9 Jul 2026 [snippet].
- Claims +125% dwell time, and in the FAQ add-to-cart and checkout rates "tripling". The agency's own numbers, with no dates, sample or baseline.
- Verdict **skip**: needs a paid model, a server and glass. Longer dwell is not proof of a sale.

**14. Zara's one-screen home [read]** (teardown above): one viewport, side arrows, no price or category visible. The author, not a user test, says it suits scarcity and not a
high-turnover shop. **Skip.**

**Other award sites, checked thinly**
- "Outfit" by ++hellohello (Site of the Day 11 May 2026) is a studio's T-shirt store, not an outfit builder; I saw only its loading screens. [seen] <https://outfit.hellohello.is/>
- Dime (7 Jan 2026) covered by a cookie notice and sale title when opened; no unusual pattern seen. [seen] <https://dimemtl.com/>
- Damso tour merch on a click wheel, Namesake scroll-to-spin carousel, ARK/8 game-like interface: one-line descriptions only [read] <https://www.theecomawards.com/collections/awwwards-sites-of-the-day>.
  The shop's own shoe wheel already covers this ground.
- The 2025 Awwwards e-commerce winner was a car maker, Scout Motors, not fashion [snippet] <https://www.awwwards.com/annual-awards/winners>

### Gaps
- Not opened: Jacquemus, Nike, SSENSE, COS, Aesop, Bode, Uniqlo, FWA. I make no claim about their current sites. No 2026 Webby website winner for fashion was found.
- I found no live brand shop with a swipeable top-over-bottom "stage"; only closet apps, a fan demo and a merchant asking for one [snippet]
  <https://community.shopify.com/t/app-for-an-outfit-builder-function/323168>. That is an opening, but also a warning that nobody has shown it sells.

---

## 2. Do these patterns help or hurt?

### Takeaway
Evidence is strong against scroll takeover, moderate for visible sizes, colours and linked looks, and weak (vendor-only) for outfit sales lift.

### Findings
- **Scroll-jacking hurts.** NN/g: most participants felt at least mildly disoriented, some thought it was a bug, task-focused users were most annoyed, and it was worse on mobile.
  Conclusion: "more user pain than benefits." [read] <https://www.nngroup.com/articles/scrolljacking-101/> (participant count not found)
- An experiment with two versions of one interface: 4.2 errors on average with scroll-jacking, 0.75 without (p < .001); satisfaction fell, time did not differ [snippet]
  <https://pietromurano.org/Papers/Voinea%20Murano%20Published%20Version.pdf>. The house rule is right; keep it.
- **3D is a bonus, not a base.** Baymard: 83% of test users did not use a 360 view when offered; add it to a full photo set, never instead of one [snippet]
  <https://baymard.com/ecommerce-design-examples/video-and-360-views>. Do not spend more on 3D; the flat photo must stay reachable.
- **Pictured pieces must be reachable.** Baymard: users get frustrated when they see an item and cannot get to it. Best-supported ways: list the pieces near the picture, or open a page listing them.
  Hotspot tags are untested by Baymard, and phones have no hover to reveal them. Keep a sold-out piece shown and labelled. [read]
  <https://baymard.com/blog/inspirational-product-images-links>. So hotspots (#15): **skip**; they also cover the garment.
- **Outfit modules and sales: no independent test found.** Stylitics reports Rhone baskets touched by styling as 39% larger, but that is self-selected; its Forrester study (+10% order value, +15% conversion) was paid for;
  a reviewer of such apps knew of no independent lift research as of Sept 2026 [snippet]
  <https://stylitics.com/resources/blog/shop-the-look-for-ecommerce/>, <https://www.angadilabs.com/blog/best-ai-complete-the-look-apps-shopify>. Build looks because they answer "what do I wear with this", and promise no number.
- **Heavy media:** the 49 MB at Bécane (above) would be unusable on Nepali 4G. [measured]

### Gaps
- No trustworthy conversion figures for rails, line-ups, or 3D cloth. The shop has no analytics, so it cannot learn this itself yet.

---

## 3. How can a restrained shop become more colourful?

### Takeaway
Let the stock supply the colour. Three moves in order: dyed ink (store data), shop by colour (navigation), wall follows the piece in focus (one CSS variable). None colours a section by choice.

### Findings

**4. Dyed ink: Raw Mango [seen, measured]** <https://rawmango.com/collections/new-collection-2025>
- Logo, icons, prices, filter bar and WhatsApp button are one deep green, `rgb(8 77 45)`; the page is a barely pink white, `rgb(255 251 250)`. Saris do the rest. Logo is in Devanagari. It reads as colourful with two UI colours.
- Fit: the demo shop's `--ink` is `#161d1a` (almost black) while its green sits in `--stone` (`#1f4d3d`). Let that green carry prices, links, primary button and the inverted footer, or make ink itself greener.
  Rule: ink must stay at 7:1 or more on the ground, already checked by `src/lib/contrast.js`.
- Verdict **adopt, S**: token values and token use only; owner-changeable.

**2. Shop by colour**
- Colorful Standard [seen] <https://colorfulstandard.com/collections/all?color_group=reds>: seven family chips (Neutrals, Browns, Reds, Yellows, Greens, Blues, Purples), each **a three-stripe sample plus its name**.
  Choosing Reds shows a strip of seven real shades and cuts 2,410 products to 382. Each choice is a URL. (Its pop-up offering 10% covered the result: do not copy that.)
- Kettlewell [seen] <https://kettlewellcolours.com/pages/colours>: over 300 colours as bordered swatches with a name under each, each linking to its own collection; order runs red, orange and on around the wheel;
  filters Colour (12 families), Tone, Season. Two columns on phones, eight on desktop (from its markup).
- Fit: names and dye hex per piece already exist. A band of real dyes in stock, sorted by OKLCH hue with neutrals last, is colourful, true and useful. On tap: a rail of those pieces, not a grid.
  Server-rendered links, so it works without JavaScript and adds almost none. Families must come from data or a tested hue table, with owner override; a hue rule alone will misfile browns and khaki.
- Always show the colour name; never colour alone. Demo stock is mostly neutrals, browns and navies, so show only families in stock.
- "Colour season" quizzes (Kettlewell's Season filter): **skip**, adds a theory shoppers did not ask for.
- Verdict **adopt, S-M**. Also gives the first real filter.

**3. The wall follows the piece in focus**
- Reference: Codrops, 11 Nov 2025: the centred card sets two background gradients, sampled from its picture on a 48 px canvas and eased with GSAP over a blurred canvas [read]
  <https://tympanus.net/codrops/2025/11/11/building-a-3d-infinite-carousel-with-reactive-background-gradients/>; code MIT <https://github.com/clementgrellier/gradientslider>
- Do **not** port it: gradients, blur and GSAP break house rules, and sampling is needless because the dye hex is already product data. Take only the idea.
- Build as one registered variable on the wall, flat colour:
  ```css
  @property --dye { syntax: "<color>"; inherits: true; initial-value: transparent; }
  .wall { background: var(--ground);                                   /* fallback */
          background: color-mix(in oklab, var(--dye, var(--ground)) 14%, var(--ground));
          transition: --dye 900ms var(--ease); }                       /* none under reduced motion */
  ```
  Set `--dye` to the ground colour by default, not transparent (a transparent mix lets the page show through). Give the attribute a server-rendered value so it works without JavaScript. The WebGL wall must read the same value.
- Contrast **[measured]** with this repo's two demo stores (WCAG ratio of ink on the mixed wall):

  | Dye | 8% | 14% | 20% | 30% |
  |---|---|---|---|---|
  | madder `#a3272e` | 11.9 | 10.8 | 9.9 | 8.5 |
  | marigold `#e39a1b` | 12.7 | 12.3 | 11.9 | 11.2 |
  | indigo `#25356b` | 11.5 | 10.3 | 9.2 | 7.5 |
  | black `#111111` | 11.0 | 9.5 | 8.2 | **6.3 fails 7:1** |

  (Kalo Dhaago, ground `#e2e3de`, ink `#161d1a`; the other store is higher in every cell.) So cap at 14%, at most 20%.
  **Catch:** `--earth` `#c8452b` is only 3.7:1 on the plain wall and drops to 2.7-3.5 at 14%. Never put earth-coloured text on the tinted wall; the same check is needed for `--ink-faint` and focus rings.
- Mixing also dirties the ground: a black garment turns the wall flat grey `#c1c1bd`. Better: skip the tint for near-neutral dyes, or fix lightness and take only the hue,
  `oklch(from var(--dye) 0.93 min(c, 0.045) h)`, which keeps ink at 13.5:1 or more for every dye tested [measured]. It is brighter and more colourful, so it needs a designer's eye before use.
- Risk (my judgement): a wall in the garment's own hue makes the garment look duller and may mislead on colour. Keep the tint faint, on the rail only; keep the plain ground on the piece page and in zoom.
- Rule: law 2 allows `color-mix()` of the four tokens; the dye is product data, not a fifth token. Needs a short ADR: "the wall may take up to 14% of the dye of the piece in focus". One colour at a time, chosen by the stock, never by section.
- I looked for and did **not** find a live fashion shop doing this; only a Shopify merchant asking how [snippet] <https://community.shopify.com/t/symmetry-how-to-change-the-background-color-of-the-product-page-according-to-different-variation/200622>
- Research on background colour is mixed: several studies favour cool store colours, one photo study favours warm, one thesis found no effect (p = .551) [snippet]
  <https://studenttheses.uu.nl/server/api/core/bitstreams/69e7677a-f005-4dd1-94cf-993a122f429c/content>. Do this for beauty, not for a sales claim.
- Verdict **adapt, S-M**.

**CSS support** (from MDN's compatibility data, read as raw JSON <https://github.com/mdn/browser-compat-data>)

| Feature | Chrome / Android | Firefox | Safari | Use |
|---|---|---|---|---|
| `color-mix()` two colours | 111 | 113 | 16.2 | already used here; safe |
| `oklch()` | 111 | 113 | 15.4 | safe |
| `@property` (smooth colour change) | 85 | 128 | 16.4 | safe; without it the colour simply jumps |
| `oklch(from ...)` relative colour | 122 | 128 | 18 | with a `color-mix` line first, or compute on the server |
| `contrast-color()` | 147 | 146 | 26 | **skip**: only returns black or white |
| scroll-driven `animation-timeline` | 115 | 159 | 26 | enhancement only |

Samsung Internet follows its Chromium version in this data; which release that is was not checked, and it matters for these phones.
MDN also warns that mid-tones can fail with both black and white [read] <https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/contrast-color>. Since dyes are known on the server, compute and test the pair there with `src/lib/contrast.js`: old phones then get plain hex and need no new CSS.

**9. Festival edit**
- Kathmandu Post, 11 Nov 2026: Dhaka sales rise after Dashain and peak at Tihar, when sisters give brothers caps; goods include caps, shawls, blouses, waistcoats and bags; pieces made elsewhere are sold as Palpali [read]
  <https://kathmandupost.com/national/2026/11/11/palpa-s-dhaka-cloth-weaves-its-way-from-festive-gifts-to-tourist-keepsakes>
- Suta shows its festive feel through garment photography and playful Hindi piece names, on a beige header [seen] <https://suta.in/>
- Fit: a dated, owner-chosen rail ("Tihar: for your brother") whose colour comes from the pieces, plus optional swapped token values for those weeks from store data. No diyas, marigold drawings or countdowns. State the maker or place only if the shop supplies it.
- **Adapt, S-M.** Needs one dated store-data field.

**10. Dhaka band**
- Regional sellers describe Palpali as heavier with strong geometry and Purbeli (Ilam) as softer and brighter, usually in red, green, black, yellow and orange [snippet, shop blogs]
  <https://houseofnepal.com.au/blogs/news/dhaka-fabric-craftsmanship-and-cultural-importance>. Named motifs and their meanings: **not found**, so do not write copy claiming any.
- A thin strip photographed from real cloth, used as one woven edge (for example on the bag or footer), would be true and local. A drawn or generated imitation breaks the spirit of laws 3 and 7. **Adapt later**, when a shop supplies a cloth and permission.

**11. Telfar's bright tiles [seen]** <https://telfar.net/>: a strip of category tiles, dark bag cut-outs on flat lime, blue and green, over an otherwise white page. Lively, but those colours are chosen by design and shout sale; text sits over the bags. **Skip.** Lesson: one colourful strip on a quiet page is enough. Shop by colour is our version.

---

## 4. Small details worth copying

- **Sizes [read]:** Baymard found many users overlooked size drop-downs; show buttons, mark sold-out clearly, make the selected one obvious, never preselect silently; on phones a swipeable row with the last one cut off works.
  <https://baymard.com/research-articles/use-buttons-for-size-selection>. **Adopt, S**: audit the current picker for silent preselection.
- **Swatches [read]:** 57% of sites hide some colours on mobile lists (2023). People miss "+7". Use a scrolling row, large targets, last swatch cut off, varied colours first.
  <https://baymard.com/research-articles/mobile-interactive-color-swatches>. **Adopt, S.**
- **Swatch markup [read, one blog, standard practice]:** real radio inputs in a named group, name includes the colour and "out of stock", stock change announced politely. <https://blog.a11yfix.dev/blog/product-variant-swatches-screen-reader-accessibility/>. **Adopt, S** (partly present already).
- **What the model wears [seen]:** Bécane prints height and size per piece. Same idea for shops that photograph people; needs a data field. **Adapt, S.**
- **Buy bar:** Baymard's older mobile report supports a pinned buy control on long pages [snippet, secondhand]. The house rule already keeps it visible at 390x780. **No change.**
- **Page transitions:** `codrops/astro-shop-view-transitions`, MIT, shows native transitions across a shop [snippet] <https://github.com/codrops/astro-shop-view-transitions>. Already built here. When colour following exists, carry the tint along with the garment so the wall does not flash. **Adapt, S.**
- **Empty states:** no good evidence or example found. Suggestion without source: the empty bag shows the dye band from #2.

## 5. Order I would build
1. Dyed ink (#4), then swatch and size audit (#7, #8). 2. Shop by colour (#2). 3. Wall follows the dye (#3), after an ADR and a look on a real cheap phone.
4. Looks line-up (#1, #6) once a "pieces in this look" list exists. 5. Festival edit (#9) before the next Dashain. The rail zoom (#5) waits until a shop has a few hundred pieces.

## 6. What could change these verdicts
- Garments whose stored hex is wrong would tint the wall wrong; check the hexes first.
- All live sites were seen from one desktop browser, some at an emulated phone size, once. No real phone, no slow network.
- Contrast figures use seven sample colours, not all of the catalogue's dyes.
