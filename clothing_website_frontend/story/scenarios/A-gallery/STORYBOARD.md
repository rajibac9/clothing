# A-gallery "The Gallery": Storyboard (V0, revision 1)

Keyframes, calibration and budgets are in [BIBLE.md](BIBLE.md). The idea and risks are in [CHARTER.md](CHARTER.md).

How to read this file:
- Scroll is in viewport-heights (vh): 780 px on the phone, 900 px on desktop. Phone and desktop now have **separate progress maps**, because the phone skips the Foyer walk.
- `{braces}` mark owner data.
- **†** marks Nepali that needs native review (CROSS_REVIEW shopper §5).
- Latin digits for price, size, stock, hours and days in both languages.

---

## 1. Screen anatomy at a station

### 1.1 Phone 390 × 780: the bar and the plinth-face label

```
y=0    ┌────────────────────────────────────────┐
       │ {Brand}            All 12  Menu  Bag 0 │ 44  bar on --veil. Line 1 brand (15 px text),
       │ {coverLine}                            │     line 2 cover line (11 px mono, ≤ 28 chars)
y=44   ├──────────────────│─────────────────────┤ ← hook tip (y ≥ 44; never under the bar)
       │             rod  │                     │
       │          ┌───────┴───────┐             │
       │          │  GARMENT      │▒            │ image box 44–598 = 554 px (0.710 vh)
       │          │  DOM <img>    │▒▒           │ shadow +116 px (0.298 vw) / +80 px (0.103 vh)
       │          │  (ADR 0007)   │▒            │
       │ ═════ plinth top face (y 575–598) ═════ │
y=598  ├════════════════════════════════════════┤ ← plinth arris = floorY = Dock top
       │ Daura shirt · Handloom cotton, Bhaktapur│ 606–630 value row (mono 11)
       │ NPR 4,850 INCL. VAT          3 left in M│ 630–654 price row (stock folds in, true only)
       │ Valley: COD · NPR 100 · 1–2 days ›      │ 654–676 delivery row (owner data; hit area 632–676)
       │ [●][ S ][ M ][ L ][ XL ][ XXL ]          │ 676–720 sizes (colour swatch first if > 1 colour)
       │ [  Add to Bag  ][ WhatsApp order ]      │ 720–764 buttons, 171 × 44 each
y=780  └────────────────────────────────────────┘ 764–780 bottom pad 16
```

Dock = 8 + 24 + 24 + 22 + 44 + 44 + 16 = **182 px** ✓.

Contract (DESIGN_SYSTEM §4, amended):
- the image box is 554 px;
- the hook is at ≥ 44;
- price, size, Add to Bag, order channel and payment/COD note sit between y 630 and 764.

Row rules:
- **Value row** (owner data `{fabric.composition}, {fabric.origin}`). On overflow, the name is truncated first and the fabric and origin are kept.
- **Delivery row.** It shows the first zone in `delivery.zones[]`:
  - `{zone}: COD · NPR {fee} · {eta} days ›`, or `pay first` when that zone has no COD.
  - `›` opens a sheet listing every zone (280 ms).
  - **There is never an unconditional "COD ✓".**
- **Order button.** Its label and link come from `order.channel` (WhatsApp or Viber).
- **Colour.** With more than one colour, the first colour is preselected. A 44 px swatch at the head of the size row opens the colour sheet. Size pills are 52 px wide, so 44 + 5 × 52 + 6 gaps = 358 px.

### 1.2 Desktop 1440 × 900: the wall label

```
┌───────────────────────────────────────────────────────────────────────────────┐ 56 bar: {Brand} · {coverLine} …… All 12 · Menu · Bag 0
│ cols 1–4 (to x 464): cover line at --fs-cover (K01 only), y 96–230            │
│ ┌ cols 1–3 (x 46–348) ─────┐   ┆ shade │   lit field (station-specific)    │
│ │ 01 / 12             mono │   ┆       │        │ rod (hook y 84)          │
│ │ Daura shirt              │   ┆       │   ┌────┴────┐                     │ garment ≤ 594 px tall,
│ │ Handloom cotton,         │   ┆       │   │ GARMENT │▒                    │ width ≤ desktopMaxWidth
│ │ Bhaktapur                │   ┆       │   └─────────┘▒                    │ (K01 0.46 · K04 0.38 · K06 0.34)
│ │ NPR 4,850 INCL. VAT      │   ┆  ═════╪═══ plinth arris y 677 (0.752) ═══ │
│ │ Valley: COD · NPR 100 ·  │   ┆       │                                   │
│ │ 1–2 days ›               │   ┆       │                                   │
│ │ ● ○   S M L XL XXL       │   ┆       │                                   │
│ │ [Add to Bag][WhatsApp]   │   ┆       │                                   │
│ │ Viber · {returnDays}-day │   ┆       │                                   │
│ │ returns · Sold by {legal}│   ┆       │                                   │
│ └──────────────────────────┘   ┆       │                                   │
└───────────────────────────────────────────────────────────────────────────────┘
```

## 2. Home walk on the phone (T1; Atelier enabled)

| Beat | Scroll (vh) | World | DOM (EN / NE) |
|---|---|---|---|
| B0 first paint | 0 | T0 plates for K01. The hero `<img>` is the LCP element, **shown at once, no fade.** | Bar: `{Brand}` / `{coverLine}`, e.g. "Handloom shirts · Lalitpur" / "हाते तानका सर्ट · ललितपुर" †. The full Dock as in §1.1. **The first real garment is on the first screen.** |
| B1 hero hold | 0.00–0.90 | K01 still. Scroll-snap start. | Unchanged. On hold entry: stock fetch (`no-store`). The stock line updates through aria-live. |
| B2 trust cut | 0.90–1.15 | **Cut.** The garment is gone at 0 ms. Held `--ground`. | The trust frame (§3). |
| B3 hall settle | 1.15–1.25 | K03 still: pier rhythm, clerestory stripes. **The phone's architectural frame.** | One pinned mono caption: "Every price is on the wall." / "हरेक मूल्य भित्तामै छ।" |
| B4 dolly | 1.25–1.90 | C2, from frames once loaded. Until then, a plate push of K03. | None. The camera moves, so the text stays out. |
| | | **Hero → bay 1 without a garment: 0.25 + 0.10 + 0.65 = 1.00 vh (780 px)** ✓ | |
| B5 bay 1 | 1.90–2.65 | K04 still. collection[0] fades in over 280 ms with the snap. | Dock. "01 / 12" appears in the value row's place for 1 s, then the row reverts. |
| B6 bay 2 | 2.65–3.30 C2 · 3.30–4.05 hold | Cut → C2 → hold | 1.40 vh (1,092 px) per piece |
| B7 bay 3 | 4.05–4.70 C2 · 4.70–5.45 hold | The same | Home shows 3. `/collection` shows all. |
| B8 | 5.45–5.55 settle · 5.55–6.05 push | K05 still, then a plate push through the door (T1). C3 on T2. | At K05: "One more room. One piece in it." / "अर्को एउटा कोठा, त्यसमा एउटै लुगा।" † |
| B9 pick | 6.05–6.80 | K06 pool. `pick` fades in. | "Our pick this week" / "यो हप्ताको हाम्रो रोजाइ". It shows **only while `home.pick.setOn` is ≤ 7 days old**; after that, collection[3] shows without the line. |
| B10 cut | 6.80–7.10 | Held `--ground` | **Only if `rooms.atelier.enabled`:** "Made here" / "यहीँ बनेको" plus the owner's `rooms.atelier.line` / `_ne`. Otherwise this beat goes straight to B12's Counter. |
| B11 Atelier | 7.10–7.80 | K07 table | Lower panel (y 430–780, solid `--ground`): `detail-strip` of the hero's 3 real detail stills, each ≥ 60vw, with mono captions from data (`{fabric.composition}` · `{stitch}` · `{label}`) |
| B12 Counter | 7.80–8.30 truck · 8.30–8.90 hold | Plate truck, then K08. The chiya prop shows **only if open now** (JS). Diyas on Tihar dates. | Bag panel (§3.2) |
| B13 Street | 8.90–9.20 cut · 9.20–9.90 hold | Held `--ground`, then K09 (no claim) | Visit card (§3.3) |
| B14 loop | 9.90–10.70 | K09 plate push into the door, then cut to the **empty** K01 still | The legal footer rises on solid `--ground` over the lower 55%. The garment is never under the footer. |
| B15 end | 10.70 (document 11.70 vh = 9,126 px) | K01, empty | "Back to the door ↑" / "ढोकामा फर्कनुहोस् ↑". The jump to 0 is invisible, and the hero fades in. |

Without the Atelier, B10–B11 drop out and the document is 10.50 vh (8,190 px).

**Load queue after first paint** (Bible §8, stock row):
1. The current hold's stock.
2. The next hold's still.
3. The next cut-outs.
4. The 3D chunk.
5. Clip frames on the ladder.

On Slow 4G this means the **first** hall dolly is a plate push. Later ones scrub at 1-in-2 (ADR 0008).

## 3. DOM blocks

### 3.1 Trust frame (B2, phone; one block, about 330 px, solid `--ground`)

- Line 1: "Sold by {legalName} · PAN {pan}" / "बिक्रेता: {legalName} · PAN {pan}"
- Line 2: `{address}`, `{landmark}`
- Hours:
  - **Server and cached:** weekly hours, e.g. "Sun–Fri 10:00–19:30 · Sat closed" / "आइत–शुक्र 10:00–19:30 · शनि बन्द" †.
  - **After hydration:** "Open now · until 19:30" / "अहिले खुला · 19:30 सम्म". When closed: "Closed now · opens 10:00. WhatsApp orders still work." / "अहिले बन्द · 10:00 मा खुल्छ। WhatsApp अर्डर अझै चल्छ।" †
- All of `delivery.zones[]`, one per line, e.g. "Valley: COD · NPR 100 · 1–2 days" and "Outside: pay first · NPR 200 · 3–5 days".
- "{returnDays}-day returns" / "{returnDays} दिनभित्र फिर्ता".
- **Tappable row (4 × 84 × 44):** [Directions / बाटो] [Call / फोन] [Viber] [WhatsApp]. Channels the owner hasn't configured are omitted.
- **Optional, if the hero has a clip:** a tap-to-play poster at 72 × 128 at the left of the block, "10 s · see it turn" / "10 सेकेन्ड · घुमेको हेर्नुहोस्" †. The video is fetched only on tap. V1 tests whether it helps (CROSS_REVIEW shopper §4).

### 3.2 Bag panel (B12)

- Empty: "Nothing here yet." / "अहिलेसम्म केही छैन।"
- With items: line items (cut-out thumb, name, size, price).
- **Total** comes from a read-only server sum (`no-store`; never summed on the client): "NPR 9,800 incl. VAT and Valley delivery · checked 14:05" / "NPR 9,800 · भ्याट र उपत्यका डेलिभरी सहित · 14:05 मा जाँचिएको" †. This is an engine/backend item.
- Buttons: [Send bag on WhatsApp] [Viber]. "Checkout" appears only with the `storefront` driver.

### 3.3 Visit card (B13)

- "Find us" / "हामीलाई भेट्नुहोस्" †
- `{address}`, `{landmark}`, and hours as in §3.1.
- [Directions] [Call] [WhatsApp] [Viber].
- **If the owner uploaded a shop-front photo:** it is shown at full card width, captioned "Our shop, {area}" / "{area} मा हाम्रो पसल". **Nothing over the generated lane claims to be her shop.**

## 4. Desktop map (1440 × 900), with the differences

| Beat | Scroll (vh) | World | DOM |
|---|---|---|---|
| Hero | 0.00–0.90 | K01 L: window reveal, sill (chiya prop only if open now), low door (S-19) | Cover line cols 1–4 at `--fs-cover`. Wall label. |
| Trust cut | 0.90–1.20 | Held `--ground` | Trust frame on one row, cols 4–12, plus buttons |
| Foyer walk | 1.20–1.30 K02 · 1.30–2.10 C1 · 2.10–2.20 K03 (C1 last frame) | Empty bench. Opening. Hall. | Caption "Every price is on the wall." at K03 |
| Bays | 2.20–2.90 C2 · 2.90–3.65 bay 1 · then 1.40 vh per piece (bay 2 hold 4.30–5.05, bay 3 hold 5.70–6.45) | C2 at 960 × 600 (ADR 0008), still at the hold | Wall label. Hover draws an underline (140 ms). |
| Plinth | 6.45–6.55 K05 · 6.55–7.25 C3 · 7.25–8.00 K06 | | As phone |
| Atelier / Counter / Street | 8.00–8.30 cut · 8.30–9.00 K07 · 9.00–9.60 C4 · 9.60–10.20 K08 · 10.20–10.50 cut · 10.50–11.20 K09 | | `detail-strip` at equal height, y 520–840. A static map image in cols 9–12. |
| Loop | 11.20–12.20 C5 | Walk to the empty K01 | Footer. Document 13.20 vh = 11,880 px. |

## 5. Timed paths: first garment to order intent (target ≤ 12 s)

**Assumptions** (from the shopper review, all estimates for V1 to measure):
- Slow 4G at 190 KB/s, 150 ms RTT, 0.65 s connection setup, 0.2 s TTFB.
- Pre-3D JS 150 KB gz, then hydration 1.0 s (phone) or 0.3 s (desktop).
- `no-store` stock fetch about 0.75 s.

**First paint (phone home).**
- 30 KB HTML/CSS + 40 KB font + 192 KB T0 = 262 KB, taking 1.38 s. Add 0.85 s, and **the garment is visible at about 2.2 s** (the LCP target is 2.2 s, hard fail 3.0 s).
- If the browser gives the deferred JS equal bandwidth, it is about 3.0 s.
- From garment visible (t = 0):
  - JS arrives at t 0.79 and **hydration ends at t 1.79**;
  - prefetch during hydration finishes: K03 + K04 + c0 by t 2.15, c1 by t 2.62.

| Path | Steps (t in s from first garment) | Order intent | From navigation (optimistic / conservative) |
|---|---|---|---|
| P1 Bio link to the hero | 0.0 hero, value row, price, delivery terms visible → 1.79 hydrated → 2.5 tap "M" (hero stock returns at 2.54; aria-live) → 3.3 tap "WhatsApp order" (`wa.me`: piece, M, NPR 4,850, link) | **3.3** | 5.5 / 6.3 |
| P1' Impatient | 1.0 tap "WhatsApp order" before hydration: a plain `wa.me` link, size asked in chat | **1.0** | 3.2 / 4.0 |
| P2 Second Gallery piece | 0.0 hero → 1.5 flick → 2.2 flick, snap to bay 1 → 3.1 bay 1 visible (assets ready at 2.15; the dolly shows as a plate push) → stock 3.55 → 4.1 flick 1.4 vh → 5.6 bay 2 visible (c1 ready at 2.62) → stock 6.05 → 7.6 look → 8.4 tap "M" → 9.2 "Add to Bag" | **9.2** | 11.4 / 12.2 |
| P2, M sold out | The strike-through is visible from 6.05. She taps M anyway, reads the stock line, picks L (+0.8). | **10.0** | |
| P3 Fast lane | 0.0 → 0.8 tap "All 12" (`<a href="#index">`, works before hydration) → 1.2 index with 12 cut-out thumbnails (48 KB, lazy) → 2.8 tap "05" (client navigation: 168 KB, 1.03 s; held `--ground` ≤ 600 ms) → 3.9 piece visible → stock 4.6 → 5.9 size → 6.7 order | **6.7** | 8.9 / 9.7 |
| P4 Deep link `/piece/x` (TikTok) | First paint 242 KB: garment at 2.1 s → 1.79 hydrated → stock 2.54 → 2.5 size → 3.3 order | **3.3** | 5.4 / 6.2 |
| Desktop P1 | Garment at 2.6 s (337 KB) → hydrated at 1.1 → 2.0 click size → 2.8 click order | **2.8** | 5.4 |

- **No path depends on clip frames or the 3D chunk.** The worst case is a sold-out size on P2, at 10.0 s, leaving 2.0 s of margin.
- **Unverified:** the `wa.me` hand-off from the TikTok, Instagram and Facebook in-app browsers on Android. V1 tests it, and Viber is the data fallback.

## 6. The memorable frame on a phone (S5)

On a phone, the holds are deliberately alike. So we place the memory on purpose:

1. **First paint (0 vh), every visit.** A shirt standing on a pale stone in window light, with its fabric, price and delivery terms written on the stone. The plinth-face label is the device, not the room.
2. **The hall at 1.15 vh** (B3): lime piers in raking stripes. It is the only full architectural frame a phone visitor sees before the first piece, and everyone passes it.

**V1 test:**
- 5 shoppers, each with 60 s of free use on the reference phone.
- A 10-minute distraction task.
- Then: "Describe one thing you remember about how this shop's site looked."
- **Pass:** at least 3 of 5 name an A-specific element (the stone or plinth, the price on the stone, the morning light, the long hall).
- **Control:** the same store as a plain white product page. If recall is no better than the control, A adds nothing on a phone.

**Fixes to try next, in order:**
- (a) Light the phone hero with the K06 dark pool in A-dark, so its edges show at the frame's sides for narrower garments.
- (b) Lengthen the hall settle to 0.25 vh. This **breaks** the ≤ 1 vh passage rule by 0.15 vh, so it needs the founder's call.

## 7. The opening in T0, reduced motion, before hydration, and no JS

- **T0 (WebGL blocked, Save-Data or weak GPU).** First paint is the same as T1. Holds are stills. Every move is a plate push or truck, then a cut. There is no pointer parallax under Save-Data.
- **Reduced motion.** Stations snap (`scroll-snap-type: y mandatory`). Changes are 200 ms opacity cross-fades. There is no 280 ms garment fade and no parallax.
- **Before hydration.**
  - Size pills are native radios.
  - The order button is a plain `wa.me` link without size.
  - "All 12" is an in-page anchor.
  - Hours are weekly.
- **No JS, "the printed catalogue."**
  - One `100svh` `<section>` per station: hold still, garment `<img>` and baked shadow `<img>`, positioned with inline CSS from the manifest.
  - The Dock's size row becomes **per-size links**: `<a href="https://wa.me/{n}?text=…">`, prefilled server-side with the piece, size, price and link. Each is labelled "Order M on WhatsApp" for screen readers.
  - The button row reads "WhatsApp: tap a size above" / "WhatsApp: माथि साइज छान्नुहोस्" †, plus a Viber link if configured.
  - No Add to Bag (the bag needs JS). The contract still shows price, size (as order links) and the payment row.
  - Optional server route `/order/whatsapp`: it accepts only `slug + size`, builds the price on the server, and redirects only to `wa.me`.
  - Hours are weekly, never "open now".

## 8. Copy deck

| Key | EN | NE |
|---|---|---|
| bar.cover2 (demo) | Handloom shirts · Lalitpur | हाते तानका सर्ट · ललितपुर † |
| bar.index | All 12 | सबै 12 |
| value (demo) | Daura shirt · Handloom cotton, Bhaktapur | दौरा सर्ट · हाते तानको कपास, भक्तपुर † |
| price | NPR 4,850 INCL. VAT | NPR 4,850 भ्याटसहित † (भ्याटसहित or भ्याट सहित) |
| delivery | {zone}: COD · NPR {fee} · {eta} days › | {zone_ne}: COD · NPR {fee} · {eta} दिन › † |
| delivery, no COD | {zone}: pay first · NPR {fee} · {eta} days › | {zone_ne}: पहिले भुक्तानी · NPR {fee} · {eta} दिन › † |
| fit (demo owner note) | Cut roomy. Between sizes? Take the smaller. | खुकुलो काट। दुई साइजको बीचमा हुनुहुन्छ भने सानो लिनुहोस्। † |
| stock.few (true only) | 2 left in M | M मा 2 वटा बाँकी |
| stock.gone (size-chart data) | The M is gone. The L is {delta} cm wider at the chest. | M सकियो। L छातीमा {delta} सेमी ठूलो छ। † |
| stock.gone (no chart) | The M is gone. Ask us about the L. | M सकियो। L बारे सोध्नुहोस्। |
| stock.down | Ask us on WhatsApp for stock | स्टकबारे WhatsApp मा सोध्नुहोस् |
| add / added | Add to Bag · Added · Bag (1) | झोलामा राख्नुहोस् · झोलामा राखियो (1) † (झोला vs Bag) |
| order | {Channel} order | {Channel} मा अर्डर |
| closed | Closed now · opens 10:00. WhatsApp orders still work. | अहिले बन्द · 10:00 मा खुल्छ। WhatsApp अर्डर अझै चल्छ। † |
| hall | Every price is on the wall. | हरेक मूल्य भित्तामै छ। |
| K05 | One more room. One piece in it. | अर्को एउटा कोठा, त्यसमा एउटै लुगा। † |
| pick (≤ 7 days) | Our pick this week | यो हप्ताको हाम्रो रोजाइ |
| visit | Find us | हामीलाई भेट्नुहोस् † |
| shop photo | Our shop, {area} | {area} मा हाम्रो पसल |
| end | Back to the door ↑ | ढोकामा फर्कनुहोस् ↑ |

**Removed in this revision:**
- "Cloth, then cut." (says nothing; कटाइ reads as harvesting).
- "This is the door." (a false claim over a generated frame).
- "Runs a thumb large" (ambiguous).
- "The light stays on the piece."
- The unconditional "COD ✓".
- "Total is confirmed on WhatsApp".
- The default "Made here" and "Cut on this table" lines.

No line contains a banned phrase or urgency language. The only scarcity line is the true stock count.
