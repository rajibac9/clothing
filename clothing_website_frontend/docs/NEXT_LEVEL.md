# Next level: what to build next, and how to add colour

Written 2026-12-28. **Nothing here is built yet.** It is the plan to choose from.

The direction stays: real clothes on a rail, shoes on the wheel, bags on the table. This adds
colour, helps people pick the right size, and makes the shop easier to share.

**How it was made:** the code was read first, then about 100 pages, repositories and live shops. Full notes with every
source, and what could not be checked, are in [research/ideas/](../research/ideas/):
[shops and colour](../research/ideas/1-experiences-and-colour.md) ·
[open source and engineering](../research/ideas/2-open-source-and-engineering.md) ·
[features and Nepal](../research/ideas/3-features-and-nepal.md) ·
[AI](../research/ideas/4-ai.md).

**Main result: no new runtime package is needed.** The home page has about 3 KB of its 150 KB JavaScript budget left, and
everything worth copying is an idea we can build in a small file of our own.

Size of the work: **S** a small change, **M** a new page or feature, **L** a project. The order is our judgement; no source
ranks these for a shop of 50 to 500 pieces.

## The order

| # | Build | What the shopper gets | Size | Backend code? | House rule |
|---|---|---|---|---|---|
| **Colour** | | | | | |
| 1 | [Shop by colour](#1-shop-by-colour) | The whole shop hung in the order of its dyes; tap a colour | M | No | Fits; note it in an ADR |
| 2 | [The wall answers the garment](#2-the-wall-answers-the-garment) | Colour behind every coloured piece | S–M | No | **Needs your yes** (law 2) |
| 3 | [Festival rail](#3-festival-rail) | A dated rail for Dashain, Tihar, New Year, weddings | S–M | No | Fits |
| **Buying with confidence** | | | | | |
| 4 | [Size help](#4-size-help) | "M is 2 cm wider than your own shirt" | M | No, but the shop measures | Fits |
| 5 | [In my size](#5-in-my-size) | Only pieces in stock in M | M | Works without; 1.10 makes it fast | Fits |
| 6 | [Three small gaps](#6-three-small-gaps) | Ask for a gone size; delivery on the piece page; full returns text | S each | No | Fits; returns text **before launch** |
| **Shopping together** | | | | | |
| 7 | [Goes with this, and Looks](#7-goes-with-this-and-looks) | Two or three pieces the owner would wear with it | M | No | Fits |
| 8 | [A shortlist to send](#8-a-shortlist-to-send) | Keep pieces, send one link to family | S–M | No | Fits |
| **Under the floor** | | | | | |
| 9 | [Faster and safer](#9-faster-and-safer) | Lighter photos, real speed numbers, screenshot tests | S each | No | Fits |
| **At about 100 pieces** | | | | | |
| 10 | [Search that reads Nepali](#10-search-that-reads-nepali) | jaket, कुर्ता and red topi all find something | M | No | Fits |

Still first, and still yours to do: your own photos, a real-phone check and a shopfront photo
([VISUAL_DIRECTION.md](VISUAL_DIRECTION.md#what-to-work-on-next)). Colour ideas 1 and 2 look only as good as the photos and the dye codes.

## What we already have (so we don't build it twice)

| Area | Built |
|---|---|
| Browsing | Rails by kind with moving cloth, shoe wheel, turning table, collections, front and back, pieces on the same rail |
| Buying | Live sizes, bag, delivery area with fee and server total, WhatsApp order with reference number |
| Help | Size chart, fit note and model note fields, visit page with opening hours, seller and complaints block |
| Engineering | Static pages, signed refresh, structured data, sitemap, page transitions, JavaScript budget gate, no-JavaScript version |
| **Missing** | Colour browsing, size filter, search, "goes with", saved pieces, size comparison, real speed data, screenshot tests |

---

# Colour

Three rules keep this from becoming a rainbow:

1. **The stock chooses the colour, never us.** Every colour comes from a dye code in the product data.
2. **One colour at a time** around a garment.
3. **Photos stay untouched** (law 4). White, grey and black clothes keep today's neutral wall.

## 1. Shop by colour

![The shop in the order of its dyes, a mock-up made from the real cut-outs](../reports/visual/next/by-colour-desktop.jpg)

*Mock-up from the 48 cut-outs already in the demo shop. Phone: [by-colour-phone.jpg](../reports/visual/next/by-colour-phone.jpg).*

**Why.** It is the most colour we can add with no new decoration, and it is a real filter. It also looks like nothing else we
found: other shops show swatches, this shows a wardrobe.

**Seen at.** [Colorful Standard](https://colorfulstandard.com/collections/all?color_group=reds): a few named families, then the real
shades; choosing Reds cut 2,410 products to 382. [Kettlewell](https://kettlewellcolours.com/pages/colours): 300+ named colours, each with its own page.

**How it fits**

- New pages `src/app/[site]/colour/page.jsx` and `colour/[family]/page.jsx`, prerendered like collections. Colours are plain links, so they work without JavaScript and can be sent on WhatsApp.
- New `src/lib/dye.js`: dye code → family and order, using OKLCH hue. Neutrals last. Tested against every dye in the demo shop, with an owner override, because hue alone misfiles browns and khaki.
- Data: `colours[].hex` is already in `PieceDTO`. The list type `ShelfPiece` (`src/lib/contracts.js`) lacks it, so the page reads full pieces, as `src/lib/rack-data.js` already does for home.
- Reuse the hung cut-outs and `src/sections/rack/`. Tapping a garment opens its piece page with the existing transition.
- On home: one row of colour links. No JavaScript added.

**Watch out**

- The rule "one piece per viewport" is about selling a piece. This page is an overview, like the index. The ADR should say so.
- A piece without a dye code can't appear. In the ERP that is `color_hex` in the variant's `metadata.storefront`. The page should list such pieces under "More pieces", never drop them.
- Always print the colour's name; never rely on colour alone.

**Done when:** every piece appears once; it works without JavaScript; targets are 44 px; page JavaScript stays inside the budget; it reads well on 390 × 780.

## 2. The wall answers the garment

![Left, now. Right, proposed](../reports/visual/next/colour-now-next.jpg)

*Left: today. Right: proposed. Made by changing two style values on the running site.
More: [six sections](../reports/visual/next/colour-desktop.jpg), [phone](../reports/visual/next/colour-phone.jpg).*

**Why.** Today every wall is the same grey. The wall takes a little of the colour of the piece in front and changes as you move
along the rail. In a room, a bright garment does throw some of its colour on the wall.

**The recipe** (three strengths tried; the strong one turned the biker jacket's wall baby pink)

- Keep the garment's **hue**. Fix lightness at 0.895 (OKLCH). Take 30% of its strength, at most 0.034.
- Reds move towards clay and stop at 0.028, so they never go pink.
- Dyes with almost no colour (strength under 0.03) keep the shop's own wall. In the demo shop 34 pieces get a tint and 17 do not.

| Checked on all 51 demo pieces | Today's wall | Worst tinted wall | Needed |
|---|---|---|---|
| Text (`--ink`) | 13.3:1 | 12.4:1 | 7:1 |
| Green (`--stone`) | 7.4:1 | 6.9:1 | 4.5:1 as button text |
| Red tick marks (`--earth`) | 3.7:1 | 3.5:1 | 3:1, marks only, never text |

**How it fits**

- `src/lib/dye.js` computes the wall colour on the server as plain hex, so old phones need no new CSS, and tests check the contrast.
- `Rail.jsx`, `Disc.jsx`, `Table.jsx` and `Orbit.jsx` put it on each piece. `Rail.module.css` and `Orbit.module.css` already paint with `--ground`. The change takes 900 ms, or happens at once with reduced motion.
- `src/scenes/room.js` reads `--c-ground` **once**, when the room opens (line 249). It needs a small "ease to this colour" step so the WebGL wall and the CSS wall match.
- Garment shadows and photos do not change. Button text keeps the shop's own ground.

**The rule it touches.** Law 2: "Sections never get a colour each; colour comes from the clothes." This follows the second half and
stretches the first, because a wall now has a colour while a piece is in front. **It needs your yes, then an ADR.** Proposed
wording: *"The wall may take the hue of the piece in front, at the capped strength in `src/lib/dye.js`. Nobody picks a colour for a section."*

**Honest limits.** We found no live fashion shop doing this ([Codrops](https://tympanus.net/codrops/2025/11/11/building-a-3d-infinite-carousel-with-reactive-background-gradients/)
has a demo; take the idea, not its blur, gradients or GSAP). Research on background colour and sales is mixed, so do it for beauty, not for a sales claim. A yellow bag
on a pale yellow wall stands out a little less than on grey. Keep the neutral wall for close-up photos, where colour must be judged.

## 3. Festival rail

**Why.** Dashain to Tihar is the peak season, and [Dhaka sales peak at Tihar](https://kathmandupost.com/national/2026/11/11/palpa-s-dhaka-cloth-weaves-its-way-from-festive-gifts-to-tourist-keepsakes),
when sisters give brothers caps. The rail is colourful because the clothes are.

**How it fits.** One optional list in store data (`fashion_space.edits`): title in English and Nepali, start and end date, piece slugs, and an
order-by date per delivery area. Checked by `src/worlds/schema.js`, shown first on home by `src/lib/rack-data.js`, gone by itself after the end
date. No drawn lamps or flowers, no countdown.

**When.** Ready by August for Dashain (tika about 10 October 2027; dates still provisional). The same data serves New Year in April and the wedding season.

**Later, if a shop supplies the cloth:** a thin woven edge photographed from real Dhaka. Never drawn or generated.

---

# Buying with confidence

## 4. Size help

**Why.** 83% of desktop and 87% of mobile clothing sites give too little size help ([Baymard, 2022](https://baymard.com/research-articles/apparel-size-information)).
Zalando's simple "runs small / runs large" flags cut size-related returns by about 4 to 7% on clothes ([SizeFlags](https://ar5iv.labs.arxiv.org/html/2106.03532)).

**What.** The shopper lays their own shirt flat, types one or two numbers, and reads "M is 2 cm wider than yours". Plus one line from the
shop beside the sizes: "Runs small. Take one size up."

**How it fits.** `fit.chart`, `fit.profile` and `fit.model_note` already exist (`src/lib/backend/erp/meta.js`) and show in `src/sections/PieceDetails.jsx`.
Add `fit.measured: "garment-flat" | "garment-round" | "body"`, because nothing says today whether a chest of 104 is the garment or the body. No comparison is shown
without it. Then a small script on the piece page only. The shopper's numbers stay on their phone, with a way to delete them.

**You:** measure each piece flat (chest, length, shoulder, sleeve), and have one person try it on.

## 5. In my size

**Why.** 39% of Baymard's test users opened a piece and found it wasn't available in their size
([Baymard, 2024](https://baymard.com/research-articles/apparel-put-size-filter-near-top-and-expand-for-sidebar-filtering)).

**What.** One row of size buttons on collections, and on Shop by colour. "In stock in M: 18 pieces." Pieces without that size leave the
list. If nothing is left, name the nearest rail that has some.

**How it fits.** A plain link or form, `?size=M`, read on the server, so Back, sharing and no-JavaScript all work. We take the rules of
[nuqs](https://nuqs.dev/docs/options) (MIT), not the package (10 KB). Letter, waist and shoe sizes are separate scales.

**Watch out.** Stock is always live, and today it is one question per piece. That works at 50 pieces; one call for many
(`BACKEND_UPGRADE.md` 1.10, already listed) makes it fast.

## 6. Three small gaps

| Gap | Why | Where |
|---|---|---|
| **Ask for one gone size.** "M is gone. Ask the shop about M" | Today the question appears only when every size is gone. About 30% are likely to leave at "out of stock" ([Baymard](https://baymard.com/blog/handling-out-of-stock-products), 2017 test) | `src/features/dock/Dock.jsx`, `src/lib/whatsapp.js` |
| **Delivery on the piece page.** "Pokhara: Rs 200, 3–5 days" | Extra costs are the top reason to abandon, 40% ([Baymard](https://baymard.com/blog/cart-abandonment-rate)). The bag knows the area but forgets it when the page closes | `src/features/bag/BagView.jsx`, `Dock.jsx`; the fee comes from store data and any total from the server |
| **Full seller and returns text** | The E-Commerce Act asks for more than we show: maker, country of origin for imports, cancellation before dispatch, how complaints are handled ([section 6](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-2-operation-of-electronic-commerce/section-6-disclosure-of-details/), unofficial translation). Wrong or faulty goods must be refunded, so "no refunds" is not safe wording ([section 10](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-2-operation-of-electronic-commerce/section-10-goods-or-services-may-be-returned/)) | `src/features/legal/LegalBlock.jsx`, `src/worlds/schema.js`, `PieceDetails.jsx` |

**A lawyer in Nepal should read the last one before launch.** Our code also calls 7 days "Nepal's consumer rule"
(`src/worlds/schema.js`), and we found no number of days in the sections we read.

---

# Shopping together

## 7. Goes with this, and Looks

**Why.** We show more of the *same* kind, never what to wear *with* it. The best example found is [Bécane Paris](https://www.becaneparis.com/):
a line of small full outfits; tap one, walk up to it, and its pieces are listed. Copy the interaction, not the medium: its phone home page had pulled about 49 MB of video.

**What.** First, two or three pieces the owner picks, on a short rail under the piece. Then a Looks page: a top hung over a bottom, as stills, each look with its own link.

**How it fits.** `goes_with: [slug]` in `metadata.storefront` and `looks` in store data; both are free-form fields the site already reads, so no backend code. Show it with
`src/sections/rack/SameRail.jsx`. Hide a pick that is out of stock. When there are no picks, use simple rules: another kind, same collection, a neutral with a colour.

**Expect little in sales.** In one large randomised test, automatic recommendations moved purchases from 6.0% to 6.1%
([Wan, Kumar and Li](https://site.warrington.ufl.edu/kumar/files/2023/07/How-do-recomemndations-help-consumer-search-products.pdf)). Bigger claims come from the companies selling the tool.

## 8. A shortlist to send

**Why.** 21% of shoppers rely on saving pieces, and 89% of sites make it hard ([Baymard, 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)).
Here the person who pays is often not the person who chose (our judgement).

**What.** A Keep button, no account. "Send to family" makes a link that shows the pieces side by side with the chosen sizes, which also covers comparing. Whoever opens it can add them to their own bag.

**How it fits.** The same pattern as `src/features/bag/store.js` (kept on the phone). New page `src/app/[site]/list/page.jsx` reads piece codes and sizes from the
link. No name or phone number in it. A sold piece shows "gone", not an error. The Keep button on home must be tiny or load late.

---

# Under the floor

## 9. Faster and safer

| Do | Why | How |
|---|---|---|
| **AVIF photos** | 30% smaller on 16 of our own cut-outs at 600 px (16.2 KB against 23.0 KB). Next's own guide says about 20%, and slower to make | Uploads: one line in `next.config.mjs` (`formats`). Baked files in `/assets/`: a script. **First** check decode time on a cheap phone, because the cloth uses these photos |
| **Speed from real phones** | Every number we have is from a laptop | Next's built-in [`useReportWebVitals`](https://nextjs.org/docs/app/api-reference/functions/use-report-web-vitals), about 3.5 KB, loaded late, sent to our own address, no personal data. It needs somewhere to store the numbers |
| **Screenshot tests** | The shoe wheel's styles once broke the clothes rails. Comparing pictures catches that kind of bug | `toHaveScreenshot` in Playwright, already installed. Start with home, the wheel and a piece, on phone and desktop |
| **Photo check** | Bad photos hurt more than bad code | Extend `scripts/cutout-check.mjs` with size, blur and "touches the edge", using sharp, already installed. Suggest the dye code from the photo for the owner to confirm |
| **Try a better cut-out model** | Cleaner edges on lace and fringe | [BiRefNet](https://huggingface.co/ZhengPeng7/BiRefNet) (MIT) through rembg, beside today's model, on 20 hard photos |

**Licence trap.** rembg's *default* model is now BRIA RMBG-2.0, which is non-commercial without a paid agreement. Our scripts name `isnet-general-use`, so we are safe. Never remove that name.

## 10. Search that reads Nepali

**Why later.** At 49 pieces a colour and a size row do the job. Build it at about 100.

**How it fits.** A server page `/search?q=`, plus one small shared file for typing. A 0.6 KB prototype found `jaket`, `pasmina`, `कूर्ता` and `red topi`,
in about 3 ms over 500 pieces on a PC (not tried on a phone). If we ever want a package, take [MiniSearch](https://github.com/lucaong/minisearch) (MIT, 6.1 KB).
Orama and uFuzzy's Unicode mode **break Nepali words apart**.

The word list matters more than the code: kurta / kurtha / कुर्ता. Drafted by AI, approved by a Nepali reader, kept in `seo.keywords_ne`, which the site already reads.

---

# Where AI helps

AI writes drafts; a person approves. **Nothing runs on the shopper's phone, and it never touches a garment photo.**

| Use | Verdict | Cost and proof |
|---|---|---|
| Search words in English, Nepali and romanised Nepali | **Yes**, with 10 | Under $1 for 500 pieces |
| Draft descriptions and tags for the owner | **Yes**, as a script | From about $0.001 (small model) to $0.02 (mid model) a piece. AI descriptions raised sales 2.1%, and 6.1% where the old text was short, in [a trial with 4.8 million shoppers](https://arxiv.org/html/2510.12049v3) |
| Similar pieces from photos ([Marqo-FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP), Apache-2.0) | Later, at 150–200 pieces | Run on a laptop; the site only stores the answers |
| Chat stylist | Later, after closing time only | You already answer on WhatsApp. The best trial compared a bot with *no answer at all* |
| Virtual try-on | **No** | It repaints the garment (laws 4 and 7), and most open models are non-commercial |

AI must never fill in fabric, size, care, price or origin. Fabric was what it got wrong most in [one test of 5,000 images](https://arxiv.org/html/2601.15711v1).

# Needs the backend first

All already in [BACKEND_UPGRADE.md](../BACKEND_UPGRADE.md): checkout and phone codes (1.4, 1.5), Khalti, eSewa and QR payment (1.8), order status (1.9). When 1.9 is ready, the best idea found is
Saleor's: a private signed link sent on WhatsApp that shows the order, with no account. Idea only; its licence does not allow copying the code into ours freely.

**Reviews:** wait for real orders. Staff-written or sample reviews are an offence under the Act as translated. Until then, a few real quotes with permission.

**WhatsApp changed.** Since 15 November 2026 the Business app has been [losing its order tools](https://faq.whatsapp.com/945451233102323); carts now arrive as plain
messages. Our message already carries the item, size, area, fee and reference, so nothing breaks, and checkout on the site matters more.

# Looked at and left out

| Left out | Why |
|---|---|
| Scroll-locked scenes | "More user pain than benefits" ([Nielsen Norman Group](https://www.nngroup.com/articles/scrolljacking-101/)); also our rule |
| Tap-points on photos | Untested by Baymard, and they cover the garment |
| [model-viewer](https://github.com/google/model-viewer), Gaussian splats | 297 KB; several megabytes a piece and soft on fabric |
| [vercel/commerce](https://github.com/vercel/commerce), [Medusa's Next.js starter](https://github.com/medusajs/nextjs-starter-medusa) | Both archived. Their useful patterns are already here |
| Embla, use-gesture, OGL | They replace things we already do with less |
| Photo search | 54 MB or more on the phone, and accuracy falls from 76% to 51% on shoppers' own photos |
| Height and weight size finder | No open body data for Nepal |
| "12 people are looking", countdowns, confetti | Against the house rules |
| `llms.txt` | Google says Search ignores it |

# Who fills in the new fields

Dye codes, "goes with", festival rails and what a size chart measures are all shop data. Until the admin app has owner editors
([BACKEND_UPGRADE.md](../BACKEND_UPGRADE.md) 2.2), someone has to type them into the ERP's JSON fields. No code change per shop, but not owner-friendly yet.

# Not verified

- Nothing here was tried on a real phone or a slow network.
- The colour mock-ups are pictures, not working features. The dyes are from the demo stock; a real shop's dye codes must be right.
- Shopping studies are mostly from the US and Europe. We found no controlled study of Nepali shoppers.
- The Act was read in an unofficial English translation.
- eSewa's and NepalPay's developer pages would not open from here.

# How we would work

One item at a time, in the order above. Each gets an ADR where it touches a rule, tests on phone, desktop and without JavaScript, contrast and budget gates,
and before-and-after pictures. Items 1 and 2 share `src/lib/dye.js`, so they belong together.
