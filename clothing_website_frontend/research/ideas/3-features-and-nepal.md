# Features that help people buy clothes, and what Nepal changes

Researched 2026-12-28. About 30 pages opened. Labels used below:
- **[opened]** I opened the page and read the fact through the fetch tool.
- **[excerpt]** I saw it only in a search result. Check it before quoting it in public.
- **[vendor]** The number comes from someone selling that feature. Do not plan on it.
- **[judgement]** My reasoning for a 50 to 500 piece shop. No source.

Most of the shopping research is US or European. I found no controlled study on Nepali shoppers.

## Ranked: what to build, how small, and who has to do it

### Takeaway
Clothes shoppers get stuck on "will it fit", "is my size here" and "what will it cost at my door". Answer those three first. Search, reviews, QR payment and tracking come later, because of catalogue size or because they need the backend.

### Already in the code (checked 2026-12-28)
CONTEXT.md did not list all of this, so I read the source. Do not rebuild it.
- **Bag:** choosing a delivery area already shows fee, days, COD or pay first, and a total added up by the server (`src/features/bag/BagView.jsx`, ADR 0027).
- **WhatsApp message:** already carries SKU, area, fee, blank lines for name and "address and landmark", and a reference like `W-7K3QD` (`src/lib/whatsapp.js`).
- **Name and address are deliberately not asked for on the site** (ADR 0027). I do not propose changing that.
- **Size chart, fit profile, model note and "size tip when gone"** already have fields and show on the piece page (`src/sections/PieceDetails.jsx`). The chart has a unit, but nothing says whether 104 is the garment or the body, or flat or all round.
- **Legal block:** name, PAN, return days, complaints phone, and registration number are on every page (`src/features/legal/LegalBlock.jsx`).
- **Sold-out piece:** already offers "ask on WhatsApp", but only when every size is gone (`src/features/dock/Dock.jsx`).

### Table

| # | Feature | Best evidence | Smallest good version for this shop | Who | Effort | Verdict |
|---|---|---|---|---|---|---|
| 1 | **Size help**: say what the chart measures, "compare with one you own", a fit note, model height and size worn | 83% of desktop and 87% of mobile clothing sites fall short; size doubt was a common reason to abandon (Baymard 2022). Fit tools raised buying in a randomised experiment (Gallino and Moreno 2018) | Mark each chart "garment, laid flat", with cm and inches. The shopper lays their own shirt flat, types one or two numbers, and reads "M is 2 cm wider than yours". Move the fit note beside the size buttons | Frontend. The chart and note fields exist. **New field needed:** what the chart measures. The shop must measure | M | **Adopt** |
| 2 | **Show what is in my size** (then kind, colour, price) | 39% of test users found their item was not available in their size and had to start again; 90% used size first when it was open at the top (one site) (Baymard 2024) | One row of size buttons above the rail. Counts only sizes in stock. Remembers the size on the phone. A plain GET form, so it works without JavaScript | Frontend, from stock it already reads | M | **Adopt** |
| 3 | **Delivery on the piece page**: fee and days for the shopper's area, before the bag | 40% abandon over extra costs, 12% because the total was not visible (Baymard, page updated Oct 2026) | The bag does this already. Remember the chosen area on the phone and show "Pokhara: Rs 150, 2 to 3 days, cash on delivery" beside Add to Bag. Any total still comes from the server | Frontend | S | **Adopt (small gap)** |
| 4 | **Complete the legal and returns text** | 60% look for the return policy on the product page; 44% of sites do not show it there (Baymard 2026). Sections 4, 6, 10, 15 and 33 of the E-Commerce Act | Add what is missing: registering body and business number, address, complaint email or form, cancellation before dispatch, maker, country of origin when imported, and three plain lines on returns beside the buy area | Frontend, with new shop fields. Editors needed in the admin | S | **Adopt, before launch** |
| 5 | **Shortlist you can send** | 21% rely on save features; 89% of sites make them hard to use (Baymard 2025-26). 63% of Indian Gen Z show items to friends or family first (Snap-funded, 2026) | "Keep" button with no account. The list lives on the phone. "Send to family" makes a link that lists the pieces and sizes. The page behind the link shows up to about 4 side by side, which also covers "compare" | Frontend only | S-M | **Adopt** |
| 6 | **Ask for one gone size** | About 30% are likely to leave when told "out of stock" (Baymard, 2017 test) | Works today only when the whole piece is gone. Add it for a single gone size: "M is gone. Ask the shop about M", with piece, colour and size filled in, and similar pieces that have M | Frontend | S | **Adopt** |
| 7 | **"Goes with", chosen by hand** | Weak. A randomised test of automatic recommendations moved purchases from 6.0% to 6.1% of product searches. Outfit claims of +10% to +39% are [vendor] | 2 or 3 pieces the owner picks, as a short rail. Hidden when a pick is out of stock. "Add both" only when both sizes are chosen | Frontend display; the picks need a field, or a data file | S-M | **Adapt** |
| 8 | Festival rail and honest order-by date | Dashain to Tihar is the peak; every share-of-year figure is an unsourced estimate | One owner-dated rail and "Order by 3 Oct to get it in Pokhara before tika". Goes away by itself after the date | Frontend, dates as data | S | **Adopt, ready by August 2027** |
| 9 | Recently viewed | Secondhand figure only: 47% of desktop sites had it | Last 6 pieces, on the phone only, at the foot of the piece page. Can be cleared | Frontend | S | **Adapt** |
| 10 | Search box | 56% of sites score mediocre or worse on search (Baymard 2026, excerpt) | From about 150 pieces: match name, kind, colour, fabric and Nepali or Roman spelling. A no-result page offers kinds, sizes in stock and WhatsApp | Frontend at this size; no search engine | M | **Later** |
| 11 | Order reference in the message | WhatsApp removed order tools from the Business app from 15 Nov 2026 | Already built (`W-7K3QD`). The change makes it more valuable. Show it on the bag page too, if it is not there | - | - | **Done** |
| 12 | Reviews with photos | Items with 5 reviews sold at 3.7 times the rate of items with none (Spiegel 2017, made with a review vendor) | First: 3 to 6 real quotes with permission, first name, town, and size bought. Later: ask by WhatsApp after delivery, buyers only | Quotes: frontend data. Real reviews: backend | S, then L | **Later** |
| 13 | QR and wallet payment | QR payments were about 72 million a month by August 2026, up about 77% | First: state "COD or QR on delivery". Later: Khalti or eSewa from the backend | Text now; the rest is backend | S, then L | **Later** |
| 14 | Order tracking | NCM has order, status and webhook calls | First: "We message you when it leaves" and the courier's own tracking link. Later: status page from the ERP | Backend | L | **Later** |
| 15 | WhatsApp Cloud API messages | Each message costs money; 1,000 free replies a month per number | None. Keep opening the ordinary chat | Backend | L | **Later**, only if volume needs it |
| 16 | WhatsApp catalogue as the shop | 500-item limit [excerpt]; no live size stock found | Optional extra, kept by the owner by hand | Owner | - | **Skip** as a build |
| 17 | Height and weight size finder | Personal size advice at Zalando sold 2.1% more but cut size returns by less than 0.5%. No Nepali body data found | - | - | L | **Skip** |
| 18 | AI try-on, "12 people are looking", countdowns | Break the house rules | - | - | - | **Skip** |

### Inferences
- Rows 1 to 6 need no new package and no change to ERP logic. What they need is **shop data**: what the chart measures, fit notes and legal details. New owner-edited fields go in `BACKEND_UPGRADE.md`.
- Rows 2 and 9 can show results as a rail or a list. The house rule against product-card grids does not have to change.
- Everything here fits in small lazy scripts. The home page has about 3 KB of its JavaScript budget left, so the size row there should be plain links or a form.

### Gaps
- No source ranks these features for a small catalogue. The order is judgement built on the evidence above.
- There is no analytics on the site, so nobody can yet tell whether any of this works. The cheapest first measure is to count WhatsApp messages that carry a reference code.

## Filtering and search: what helps, and from how many pieces?

### Takeaway
For clothes, size is the filter that matters, and it must mean "in stock in my size". At 50 pieces a size row is enough. A search box starts to pay somewhere above 150.

### Cited Findings
- 39% of test users reached a product page and found the item was not available in their size, which forced a restart. One Nordstrom user spent 8 minutes on jeans before learning the pair was sold out in her size; an Express user scrolled past 26 pairs. [opened] — [Baymard, 4 Jun 2024](https://baymard.com/research-articles/apparel-put-size-filter-near-top-and-expand-for-sidebar-filtering)
- 90% filtered by size first when that filter was open and at the top. This was seen on one site only, Levi's. Baymard advises buttons rather than a list. [opened] — [same article](https://baymard.com/research-articles/apparel-put-size-filter-near-top-and-expand-for-sidebar-filtering)
- One long unsorted list mixing number and letter sizes performed badly, so group sizes by type. [excerpt] — [Baymard, about Mar 2024](https://baymard.com/research-articles/apparel-how-to-format-size-options-in-the-size-filter)
- 61% of sites do not show their important filters in the list itself. [excerpt] — [Baymard, about Nov 2023](https://baymard.com/blog/promoting-product-filters)
- 56% of sites score "mediocre or worse" on search; four in five have autocomplete, and only 19% do it well. [excerpt] — [Baymard search articles](https://baymard.com/research-articles/collections/on-site-search)
- NN/g suggests infinite loading only for lists under about 40 products a page, and says a visible count and good filters still matter there. [excerpt] — [NN/g](https://www.nngroup.com/articles/alternatives-pagination-listing-pages/)
- Baymard has criticised size drop-downs because they hide sold-out sizes until late; buttons show them at once. 57% of sites still do not use buttons. [57% opened; the reason is excerpt] — [Baymard product pages, updated 18 Mar 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)

### Inferences
All [judgement]:

| Pieces | Offer |
|---|---|
| about 50 | Size row, and rails by kind. Nothing else |
| 50 to 150 | Add colour (use the dye hex already stored) and sort by price or newest |
| 150 to 500 | Add price bands, one theme filter the owner names (Wedding, Winter, Office) and a search box |

- Keep the choice in the address (`?size=M`), so it survives Back and can be sent on WhatsApp.
- Never land on an empty page. "Nothing in M here. 7 shirts in M are on the next rail."
- Letter, number, shoe and free sizes are different scales. Remember one size for each scale.
- Say "In stock in M: 18 pieces". Pieces without that size should leave the list, not turn grey.

### Gaps
- I found no published minimum catalogue size for filters or search, from Baymard or NN/g.
- I found no Baymard figure for no-results pages.

## Size confidence: what works without return data?

### Takeaway
Measure the garment, say how it fits, and let people compare with something they own. This raises confidence and sales. Expect only a small drop in returns.

### Cited Findings
- 83% of desktop and 87% of mobile clothing sites miss at least one of ten sizing basics. The ones that matter here: inches and cm, a guide for each product type, a link next to the size buttons, how to measure, a contact link inside the guide, model measurements and the size worn, and Back closing the guide rather than leaving the page. [opened] — [Baymard, 6 Jul 2022](https://baymard.com/research-articles/apparel-size-information)
- In the same tests, users judged fit from a model's height, chest and waist, and one valued the note "runs half a size small". Users also struggled to choose when they did not know the measurements of their own clothes. [opened] — [same](https://baymard.com/research-articles/apparel-size-information)
- 23% of sites show no human model; 37% give no image that shows scale. [opened] — [Baymard 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- Randomised field experiments: shoppers with a virtual fit tool were likelier to buy and spent more, and the retailer paid less for returns and multi-size orders. Direction only; I did not find effect sizes. [excerpt] — [Gallino and Moreno 2018, HBS page](https://www.hbs.edu/faculty/Pages/item.aspx?num=53231)
- Zalando's "runs small / runs large" flags cut **size-related** returns by 3.8% (shoes, 720,000 customers a group), and by 4.3% and 6.6% (clothes, over 180,000 a group). These are relative cuts. [opened] — [SizeFlags, 2021](https://ar5iv.labs.arxiv.org/html/2106.03532)
- Zalando's earlier personal size advice raised conversion by 2.1% and had no significant effect on size returns (under 0.5%). [opened] — [same paper](https://ar5iv.labs.arxiv.org/html/2106.03532)
- For new items with no data, Zalando has people of standard size try them on and answer: clear size issue, possible size issue, or good fit. [opened] — [same paper](https://ar5iv.labs.arxiv.org/html/2106.03532)
- "Compare with a garment you own" is an established method. ASOS launched one from Virtusize that showed the gap in cm for each measurement. The article is old and I could not confirm ASOS still has it. [excerpt] — [Econsultancy](https://econsultancy.com/asos-launches-new-virtual-fitting-tool-in-bid-to-reduce-returns/)
- The common mistake is mixing flat width with full circumference. [excerpt] — [MyStyle5](https://mystyle5.com/compare-flat-clothing-measurements/)
- One local shop asks buyers to send height and weight on Instagram for a size. The buyer pays the courier to exchange. [opened] — [XLNC](https://xlnc.site/)

### Inferences
- **The sum needs no library.** For each size: garment width minus the shopper's own width, both measured flat. Show the nearest size and the difference in words. The demo chart gives a chest of 104, which looks like all round, so the chart must say which it is before any sum is safe. Never convert to a circumference silently.
- **What to measure.** Tops: chest pit to pit, length, shoulder, sleeve. Bottoms: waist flat, hip, inseam, hem. Kurtas: chest, length, hip or slit. Shoes: insole length.
- **The try-on note is the cheapest win.** One staff member tries each new piece on and records "true / small / large", their height, and the size worn. It is the small-shop version of Zalando's method.
- Keep the shopper's own numbers on the phone only, with a way to delete them.
- Show the size note beside the size buttons in the page itself. A pop-up guide is the second choice.

### Gaps
- No open body-size data for Nepali adults that would support a height and weight finder. I found only small height samples, for example 110 men averaging 160.4 cm and 104 women averaging 151.8 cm. [excerpt] — [ResearchGate](https://www.researchgate.net/publication/357618329_A_study_of_height_weight_and_body_mass_index_in_Nepalese)
- I found no measured return effect for the "compare with your own" method on its own.
- Nepali clothing return rates of 28 to 42% come from a chatbot seller's blog with no visible source. [vendor] — [Sajedar](https://www.sajedar.com/articles/how-to-start-online-clothing-business-nepal-guide)

## Favourites, sharing, recently viewed, gone sizes, and "goes with"

### Takeaway
Combine favourites, compare and sharing into one shortlist that needs no account. Expect little from recommendations.

### Cited Findings
- 21% of 1,193 people said they rely on save features (2025). 89% of sites do not make saving easy. [opened] — [Baymard 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- 75% of benchmarked sites force an account to save; 19% of US shoppers had abandoned a cart in the past quarter solely because of a forced account. [opened] — [Baymard, 2017, updated 2025](https://baymard.com/blog/handling-out-of-stock-products)
- India, 1,008 Gen Z internet users, June 2026: 63% usually show items to friends or family before buying, and 75% talk to friends when undecided at the basket. Snap paid for the study, and it covers festive shopping in general. [excerpt] — [afaqs](https://www.afaqs.com/news/advertising/creators-inspire-friends-seal-gen-zs-festive-buys-snapchat-gwi-study-12255009)
- About 30% are likely to leave when a product is "out of stock" (2017 test). Baymard calls email alerts and wishlists poor substitutes for taking the order with a longer delivery time, and says to show alternatives. For goods that will not return, it says so plainly and puts alternatives near the top. [opened] — [Baymard](https://baymard.com/blog/handling-out-of-stock-products)
- Back-in-stock message conversion claims run from 5% to 60% depending on the seller. One writer tried to trace the WhatsApp figures and could not. [vendor] [excerpt] — [oToK](https://otok.io/en/articles/back-in-stock-alerts)
- Randomised test, 573,665 product searches at a US retailer: visitors shown recommendations bought in 6.1%, others in 6.0%. Significant, but tiny. The recommended items were mostly substitutes. [opened, text read] — [Wan, Kumar and Li](https://site.warrington.ufl.edu/kumar/files/2023/07/How-do-recomemndations-help-consumer-search-products.pdf)
- Outfit results of +10% order value and +15% conversion come from Stylitics, about its own product. [vendor] [excerpt] — [Stylitics](https://stylitics.com/resources/blog/fashion-ecommerce-merchandising/)

### Inferences
- The shortlist link should carry piece codes and sizes only. No name and no phone number. Unknown or sold pieces show "gone", not an error.
- The WhatsApp preview card should say "5 pieces from [shop]". People decide from that card.
- Someone opening the link should be able to add straight to their own bag. In many families, the person who pays is not the person who chose. [judgement]
- "Ask about M" is a stronger step than "notify me", because it starts a chat the shop can close. It also needs no message system.
- Hand-picked pairs are realistic at 50 to 500 pieces. An algorithm has too little data.

### Gaps
- No evidence found on sharing a clothes shortlist in Nepal.
- The recently-viewed figure (47% of desktop sites) is secondhand and at least 21 months old. [excerpt] — [PageFly](https://pagefly.io/pages/add-a-recently-viewed-items-list)

## Bag, delivery, address, and cash on delivery

### Takeaway
Show the whole price before the chat opens, and collect an address a rider can use. Confirming by message is sensible, but every number on how much it helps comes from a vendor.

### Cited Findings
- Reasons for abandoning: extra costs 40%, slow delivery 20%, distrust with card details 19%, forced account 18%, long checkout 17%, returns policy 13%, total not visible 12%. US shoppers, leaving out people just browsing. [opened] — [Baymard, updated 28 Oct 2026](https://baymard.com/blog/cart-abandonment-rate)
- 67% of sites show no estimated total near the buy button. [opened] — [Baymard 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- The average checkout has 11.3 fields (2024), and 8 would do for most. [excerpt] — [Baymard](https://baymard.com/research-articles/checkout-flow-average-form-fields)
- In a Kathmandu Valley survey (250 shoppers, journal article Sept 2025), 144 (57.6%) chose cash on delivery. The sample is young and only from the Valley. [opened, text read] — [Apex Journal 4(2)](https://www.nepjol.info/index.php/ajbm/article/download/84698/64593/242388)
- Digital payment was 35% of orders in Daraz Nepal's 11.11 sale in 2025, by Daraz's own count. [excerpt, secondhand] — [bimalrp.com](https://bimalrp.com/ecommerce-gtm-strategy-nepal/)
- Claims that WhatsApp confirmation cuts refused parcels by 30 to 40% have no visible method. No controlled study found. [vendor] [excerpt] — [Dondy](https://www.dondy.net/post/whatsapp-cod-order-confirmation-for-shopify-how-to-reduce-returns-by-40)
- Open address data exists: 7 provinces, 77 districts, 753 local levels, 6,743 wards, with English and Nepali versions, about 104 KB minified, reported as MIT. [excerpt] — [write-up](https://dev.to/anilkumarthakur60/nepals-complete-administrative-data-in-json-7-provinces-77-districts-753-local-levels-4fol)

### Inferences
- **Keep the current design.** Area, server total, then name and address in the chat is short and stores nothing personal. The evidence does not justify an address form before the site can place orders.
- **When checkout comes** (BACKEND_UPGRADE 1.5): name, phone, district, municipality, ward (optional), landmark (required) and note. That is 7 fields. Do not ship the whole 104 KB file; load the municipalities of one district when it is picked.
- The one gap now is timing. The fee is personal only in the bag. Show it for the remembered area on the piece page.
- Honest ways to cut refusals: the exact total before ordering, a day range, size help, and a clear "check the parcel at the door" rule if the shop's courier allows it. Never punish the buyer in the wording.

### Gaps
- No independent refusal rate for Nepali clothing orders.
- I did not find guidance on landmark address fields.
- I did not open the address repository or check its licence file.

## Nepal: law, WhatsApp, payment, couriers, seasons, and phones

### Takeaway
Two dated facts change the plan. The E-Commerce Act puts specific text on the site and makes "no refunds" unsafe wording. And WhatsApp has just removed order tools from its Business app, so our message has to carry the whole order by itself. It already does.

### Cited Findings: E-Commerce Act 2081 (unofficial English translation; not legal advice)
- **It applies to small online sellers.** The Kathmandu Post says it covers sales through Facebook, Instagram, TikTok and WhatsApp. The Act took effect on 15 April 2025, and unregistered sellers counted as illegal from 20 July 2025. [opened] — [Kathmandu Post, 20 Jul 2025](https://kathmandupost.com/money/2025/07/20/unregistered-online-sellers-now-illegal-in-nepal-under-new-e-commerce-law)
- **What the site must show (s.4):** platform name; business name, address, registering body and number; offices and branches; any licence; whether it sells its own list or is an intermediary; PAN or VAT; email, phone and social links; customer service contact; complaint contact; and the portal listing number. Changes must be posted within 48 hours. [opened] — [Section 4](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-2-operation-of-electronic-commerce/section-4-establishment-of-an-electronic-platform/)
- **What each product must show (s.6):** name and image; final price with tax; extra delivery cost; care or precautions; delivery time; payment methods; warranty; maker; country of origin if imported; whether it can be returned and how; whether an order can be cancelled before dispatch; main terms in plain language; and how reviews and complaints are handled. [opened] — [Section 6](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-2-operation-of-electronic-commerce/section-6-disclosure-of-details/)
- **Returns (s.10):** if goods do not match the description, the shop must take them back without conditions. It may offer something of equal value if the buyer wants it. Otherwise it must refund the price with tax. [opened] — [Section 10](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-2-operation-of-electronic-commerce/section-10-goods-or-services-may-be-returned/)
- **A shop selling its own goods (s.15) must also** accept return and refund for late or defective goods. It must not let anyone pose as a customer in reviews, and must not advertise misleadingly. [opened, text read] — [Prime Law PDF, 2025](https://primelawnepal.com/wp-content/uploads/2025/06/Nepals-E-Commerce-Act-2025-1.pdf)
- **Penalties:** breaking those s.15 duties (fake reviews, misleading ads, warranty, refusing such returns) falls under s.21(e), which carries NPR 50,000 to 500,000, or 6 months to 3 years in prison, or both. [opened] — [Section 21](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-4-offences-and-punishment/section-21-deemed-to-have-committed-an-offense/), [Section 23](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-4-offences-and-punishment/section-23-punishment/)
- Missing platform, listing or product details is reported as NPR 20,000 to 100,000. [opened] — [Vidhica](https://vidhica.com/blogs/ecommerce-business-registration-nepal); the Kathmandu Post says up to [Rs 200,000](https://kathmandupost.com/money/2025/07/20/unregistered-online-sellers-now-illegal-in-nepal-under-new-e-commerce-law) for unregistered sellers. **These conflict.** I did not open s.22.
- **Complaints (s.33):** by electronic means, in writing or in person. Tell the buyer it is registered, decide within 15 days, and run an online complaint route. [opened] — [Section 33](https://nepallaws.com/Laws/electronic-commerce-e-commerce-act-2081/chapter-5-miscellaneous/section-33-grievance-management/)
- Only giving information or promoting goods is not e-commerce under the definition in s.2. [opened, text read] — [Prime Law PDF](https://primelawnepal.com/wp-content/uploads/2025/06/Nepals-E-Commerce-Act-2025-1.pdf)

### Cited Findings: WhatsApp
- From 15 Nov 2026 the Business app loses the Orders tab, order creation, accept and decline buttons, order status and tracking. Sellers with active orders had until 28 Dec 2026. Catalogues, collections and customer carts stay. [opened] — [WhatsApp Help Center](https://faq.whatsapp.com/945451233102323)
- Business Platform (API): billed per delivered message since 1 July 2025. From 1 Oct 2026, utility messages inside the 24-hour window are charged, and replies are free only up to 1,000 a month per number. Without a payment method on file, replies stop after that. Nepal has its own rate card since that date. [opened] — [Meta](https://developers.facebook.com/docs/whatsapp/pricing/)
- Nepal rates, in USD per message: marketing 0.0732; utility, authentication and extra replies 0.0034. Not from Meta's own card. [excerpt] — [Swarmhit](https://www.swarmhit.com/blog/whatsapp-business-api-pricing)
- Catalogue limit: 500 items in the Business app. Third-party sources agree; I saw no Meta page for it. [excerpt] — [SleekFlow](https://sleekflow.io/en-gb/blog/whatsapp-catalog)

### Cited Findings: payment
- **Khalti:** `POST /epayment/initiate/` from the server, with the secret key in the header. Amounts are in paisa, minimum Rs 10. The link lasts 60 minutes. Look the payment up afterwards, and only `Completed` counts as paid. Sandbox at `dev.khalti.com/api/v2/`. [opened] — [Khalti docs](https://docs.khalti.com/khalti-epayment/)
- **eSewa ePay v2:** signed form (HMAC-SHA256, Base64), a signed reply, and a status check. [excerpt] — [eSewa docs](https://developer.esewa.com.np/pages/Epay-V2). **The site timed out on all three tries from here.** Read it before planning.
- **Fonepay dynamic QR:** create and check calls, HMAC-SHA512, credentials through an acquiring bank. Seen only in unofficial copies. [excerpt] — [API copy on GitHub](https://github.com/DexA1948/fonepay-dynamic-qr-demo/blob/master/API_Details.md)
- **NepalPay QR (NCHL):** merchants join through a bank or payment provider. [excerpt] — [NCHL](https://nchl.com.np/nepalpay-qr-interoperable-qr-based-transaction/). NCHL's developer docs refused my request, so the technical details are not verified.
- QR use: 72.44 million payments in the month to mid-August 2026, up about 77% in a year. News report of central bank data. [excerpt] — [Banking News](https://bankingnews.com.np/2026/09/7094/)

### Cited Findings: couriers
- **Nepal Can Move:** calls for branches, delivery charge, create order, status and webhooks; 1,000 orders and 20,000 lookups a day; a sandbox. Webhooks are not signed, so status must be checked again. The PHP SDK is MIT and unofficial. [opened] — [GitHub](https://github.com/Laravel-Nepal/nepal-can-move-php)
- NCM starts at Rs 70 to a branch and Rs 120 to a home inside the Valley, and Rs 120 outside. It publishes no COD or return fee. None of the other couriers checked publishes current rates. [opened] — [Digital Solution, checked 12 Aug 2026](https://digitalsolutionnepal.com/nepal-courier-charges-online-sellers/)
- **Pathao:** sources conflict on whether Nepal has an API. One says bookings go through the merchant app, another says there is a REST API. No official Nepal docs found. [excerpt] — [Rupakheti](https://www.ujjwalrupakheti.com.np/ecommerce-website-nepal/), [Sajedar](https://www.sajedar.com/articles/nepal-can-move-vs-pathao-ecommerce-clothing-delivery-nepal-guide)

### Cited Findings: how local clothing shops sell, seasons, and phones
- XLNC (tees and hoodies): own site plus Instagram and phone, COD, free delivery over Rs 2,000, fee shown at checkout. No refunds, one size exchange within 3 days, buyer pays the courier. It has price sorting; no reviews or wishlist are mentioned. [opened] — [XLNC](https://xlnc.site/)
- Exchange windows of 3 to 7 days are usual among the four shops found. [excerpt] — [PR Faashion](https://prfaashion.com/women/dress), [Aadima](https://aadimanepal.com/)
- Relying on social media alone is risky: the September 2025 block on 26 platforms cut one Pathao branch's parcel intake to zero on one day. [excerpt] — [Kathmandu Post, 9 Sep 2025](https://kathmandupost.com/money/2025/09/09/online-businesses-paralysed-operators-and-workers)
- 2027 dates, all provisional: Ghatasthapana 30 Sept, tika 10 Oct (some say 9), Tihar 27 to 31 Oct. [excerpt] — [Dashain](https://www.aroundtrail.com/guides/dashain-2027-dates-schedule), [Tihar](https://theeverestholiday.com/blog/dashain-and-tihar-2027-in-nepal-dates-closures-and-trekking)
- Shares of yearly sales at the festivals (38 to 65%) come from blogs with no named source. Ratopati calls the popular 60% claim hearsay. [excerpt] — [Ratopati](https://english.ratopati.com/story/84078/dashain-economics-should-we-only-increase-spending-or-domestic-production-as-well)
- Android 79.59%, iOS 20.4% of mobile use, November 2026. [opened] — [Statcounter](https://gs.statcounter.com/os-market-share/mobile/nepal)
- Common screens, October 2026: 414x896 (12.7%), 360x800 (12.4%), 384x832 (8.6%). [excerpt] — [Statcounter](https://gs.statcounter.com/screen-resolution-stats/mobile/nepal/2009)
- About 56% of people use the internet, although 4G subscriptions equal 92% of the population (many people have two SIMs). [excerpt] — [DataReportal](https://datareportal.com/reports/digital-2026-nepal), [Nepali Telecom](https://www.nepalitelecom.com/4g-users-in-nepal)

### Inferences
- A site with a bag that ends in a WhatsApp order probably counts as e-commerce, not promotion. Treat it as covered until a Nepali lawyer says otherwise.
- **"Exchange only, no refund" is unsafe as a blanket rule.** It can cover a buyer who picked the wrong size. It cannot cover a wrong, faulty or late item.
- The code sets a 7-day minimum return window and calls it Nepal's consumer rule (`src/worlds/schema.js`). I found no number of days in sections 10 or 15 as translated. Ask the lawyer about that too.
- Missing required data should show in the shop's setup as "still needed", not as an empty line on the public site.
- WhatsApp carts from a catalogue now arrive with no order tools behind them. Our own message is at least as good, because it carries the item code, area, fee and reference. It carries no total on purpose; the shop confirms it.
- A payment key must never be in the frontend. QR and wallets are backend work in every case.
- One visitor in five is on an iPhone. Test the cloth and the size row in Safari.

### Gaps
- I did not find the official Nepali text of the Act. A lawyer should check the wording. The seven-day refund limit in a separate Directive is only secondhand.
- Not verified: eSewa and NCHL technical details, Fonepay official docs, a Pathao Nepal API, any fee charged by a wallet or bank.
- Whether NepalPay and Fonepay QR codes now work across both networks was not confirmed.

## Trust: reviews, returns wording, and shop proof

### Takeaway
A new shop gains more from proof it already has (a door, a registration number, a person who answers) and clear returns than from an empty review section.

### Cited Findings
- Products with five reviews sold at about 3.7 times the rate of products with none. Most of the gain comes from the first few, and buying peaks at 4.0 to 4.7 stars, not 5. Data is from 2017, made with a review vendor, at larger shops. [excerpt] — [Spiegel Research Center](https://spiegel.medill.northwestern.edu/how-online-reviews-influence-sales/)
- 60% of 1,032 people look for the return policy on the product page. 15% of 1,026 had left an order in the last quarter over it. 89% of sites do not answer bad reviews. [opened] — [Baymard 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- I found no peer-reviewed study showing that customer photos raise clothing sales or cut returns. The 69% claim is from a review seller, 2018. [vendor] [excerpt] — [PowerReviews](https://www.powerreviews.com/wp-content/uploads/2018/07/ReviewsGuide_Apparel_071818.pdf)
- Paying in advance is a known risk for buyers in Nepal: some shops take the money and disappear. [excerpt] — [Kathmandu Post, 11 Feb 2024](https://kathmandupost.com/money/2024/02/11/as-online-shopping-takes-off-cases-of-fraud-tick-up)

### Inferences
- **Suggested returns wording** (lawyer to check; the days are shop data):
  > Wrong size? Exchange it within 7 days. Keep it unworn, with the tags on. You pay the courier.
  > Wrong piece, faulty, or late? We take it back and refund you in full. We pay the courier.
  > A problem? Message Sita on 98XXXXXXXX. We answer within 15 days, usually the same day.
- "Usually the same day" may be shown only if the shop really does it.
- **Reviews, when built:** only from real orders; show size bought and "small / true / large"; show bad ones; ask before using a photo of a person. The fit answer then feeds feature 1. Do not show stars until a piece has about five. [judgement]
- Never add sample or staff-written reviews, not even as a placeholder on a live shop. That is an offence under the Act as translated.
- Shop proof that costs nothing: a photo of the real shopfront, the opening hours already built, years in business, and the name of the person who answers WhatsApp.

### Gaps
- No Nepali study found on which trust signals change buying.
