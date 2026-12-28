# B: The Shutter. Storyboard (V0 rev 1.2, paper)

> **rev 1.2 (2026-12-20):** the beat table in §1 is the **streetwear**
> profile and is unchanged. The traditional profile's walk is in §1b
> (BIBLE §10, ARCHETYPES.md).

> Beat sheet for the home walk at **390×780** and **1440×900**, the 21:00 first
> screen, the other routes, the timed buy paths (now including JS and
> hydration), and the T0 / reduced-motion / no-JS opening. Keys, crops,
> stations and loading order: `BIBLE.md`. `{braces}` = data. Example values
> come from a fictional streetwear store, *kalo dhaago*, Khichapokhari
> (concrete dressing). Latin digits for price, size, stock and times in both
> languages. Lines marked **[NR]** need native Nepali review.

Units: 1 screen = 780 px (phone) / 900 px (desktop). Station sections use
`scroll-snap-align: start`, `scroll-snap-type: y proximity`.

---

## 1. Home, 390×780

### B0: the first screen (product on screen 1, then the shop)

```
y 0    ┌──────────────────────────────────────┐
       │ {mark}   Rail 12   Menu   Bag (0)    │ 44  bar, solid --ground
y 44   ├──────────────────────────────────────┤
       │  K01 plate: balcony underside         │
y 80   │  ┌ SIGNBOARD (DOM): kalo dhaago ┐     │ 80–135  --ground fill, 1px --ink frame, display 30px
y 135  │  └──────────────────────────────┘     │
y 167  │  ▓▓▓▓ shutter (P2) 0% / 15% ▓▓▓▓▓     │ 167–452 opening
y 452  │  paving                               │
y 470  ├───────────────────────────────────────┤ band, solid --ground, hairline top
       │ ORDERS ANY TIME · SHOP OPENS 10:00    │ 482–500  status (clock-gated; taps to /visit)
       │ khichapokhari, since 2019.            │ 508–546  cover, title 30px
       │ [72px cut-out] ON THE DOOR            │ 558–638  door row = <a href="#door">, 80px target
       │                Khadi overshirt, wash… │
       │                NPR 4,850 · INCL. VAT · COD │
       │ [■■■■■■ Straight to the clothes ↓ ■■■] │ 650–694  full-width 44px button, --ink fill
       │ or scroll to open the shutter         │ 706–726  mono cue
       │ VALLEY DELIVERY NPR 100 · 1–2 DAYS    │ 734–754  owner data
y 780  └───────────────────────────────────────┘
```

| Element | EN | NE |
|---|---|---|
| Bar | `{mark}` · `Rail 12` (→ `/collection/{featured}`) · `Menu` · `Bag (0)` | `र्‍याक 12` · `मेनु` · `झोला (0)` |
| Status, open | `OPEN NOW · UNTIL 19:30 · ORDERS ANY TIME` | `अहिले खुला · 19:30 सम्म · अर्डर जुनसुकै बेला` |
| Status, closed (lead line) | `ORDERS ANY TIME · SHOP OPENS 10:00` | `अर्डर जुनसुकै बेला · पसल 10:00 मा खुल्छ` |
| Status, frontage ≠ shutter | appends `· LEVEL 2, CIVIL MALL` (`{frontage label}`) | same, data |
| Cover | `{coverLine}`, else `{street}, since {since.ad}.` → `khichapokhari, since 2019.` | `{since.bs} देखि {street_ne}मा।` → `2076 देखि खिचापोखरीमा।` **[NR]** |
| Door row | mono `ON THE DOOR` · `{hero.name}` · `NPR 4,850 · INCL. VAT · COD` (COD only if `delivery.codZones` covers the Valley) | `ढोकामा` · `{hero.nameNe ?? name}` · `NPR 4,850 · भ्याट सहित · COD` **[NR: NPR vs रु]** |
| Button | `Straight to the clothes ↓` | `सिधै लुगामा ↓` |
| Cue | `or scroll to open the shutter` | `वा सटर खोल्न स्क्रोल गर्नुहोस्` |
| Delivery | `VALLEY DELIVERY NPR {feeValley} · {etaValley}` | `उपत्यकाभित्र डेलिभरी NPR {fee} · {eta}` |
| Skip link (on focus) | `Skip to the clothes` | `सिधै लुगामा जानुहोस्` |

The 72 px door-row image is the hero's own cut-out (a 144 px-tall, 4 KB
variant), untinted, on `--ground`. It is the same piece as B3, so "one piece
per viewport" holds. It answers S1 without reading: *this shop sells this
kind of clothes.*

### 1a. The 21:00 first screen (the bio-link peak, designed explicitly)

`data-shop="closed"`, `data-sky="night"`.
- **World:**
  - P1/P2 take a flat 25% `--ink` layer (the cap). The paving stays
    ≥ L* 45, so the street reads.
  - The shutter is at 0%.
  - The **signboard is DOM and untinted**, so her name in her colours is the
    brightest thing in the upper half.
- **Band:** identical layout. The **first line reads `ORDERS ANY TIME · SHOP
  OPENS 10:00`**. The door row shows the hero's real colours and price.
  `Straight to the clothes ↓` is the primary action.
- **Rise:** shorter. 0 → 100% over **0.30 screen** + a 0.15 hold with the
  interior lit ("inside, the light is on").
- **B2 caption** (clock-gated) **[NR]**:
  - concrete: `the real one opens at 10. this one's open.` · `असली पसल 10 बजे खुल्छ। यो चाहिँ खुला छ।`
  - textile: `The shop on {street} opens at 10:00. This one is open.` · `{street}को पसल 10:00 मा खुल्छ। यो चाहिँ खुला छ।`

V1 runs this screen at 21:00 NST on the reference phone.

### Beats

| Beat | Scroll (screens) | World (Layer 1) | DOM (Layer 2/3) |
|---|---|---|---|
| **B0** | 0.00 | K01 at the real rest (0% / 15%), tint = now | as above |
| **B1** shutter | open 0.00–0.40 (15→100%) · closed 0.00–0.30 (0→100%) | P2 `translateY` + `clipRect`, 1:1 with scroll, linear | Band pinned; nothing moves but the shutter |
| **B2** open | to 0.45 | hold, interior lit | Caption, clock-gated. Open: concrete `shutter's up.` · `सटर खुल्यो।`; textile `Open since {openTime}.` · `{openTime} देखि खुला।` Closed: §1a **[NR]** |
| **B3** **first garment** | **0.45 (351 px)**, hold 0.45–1.65 | **Hard cut** → K02; hero `<img>` 554 px (y 44–598), hook at y 44; derived wall shadow falls right; 2% settle (T1/T2) | Dock, below. Garment area = `<a>` to `/piece/{slug}`, label `Details: {name}` · `विवरण: {name}`. aria-live: `On the door: Khadi overshirt, NPR 4,850.` |
| **B4** rail 1 | 1.65–2.85 | Hard cut → K03 `rail-a` pose 0, `collection[0]` | Dock; right mono `02/12 · THE RAIL` · `02/12 · र्‍याक` |
| **B5** rail 2 | 2.85–4.05 | Hard cut → K03 `rail-a` pose 1, `collection[1]` (hung 0.3 m further along the rail) | Dock; `03/12 · THE RAIL` |
| **B5b** up close | 4.05–4.85 | **Held `--ground` cut**, no plate | `detail-strip` of the **hero**, which ties the moment back to the door piece. Title `Up close: {hero.name}` · `नजिकबाट: {hero.name}`. 3 owner stills (hem, stitch, label), each 70vw × 340 px, swipe; mono captions from `details[].caption` → `HEM · DOUBLE-TURNED, 2 CM`. First tile: the owner reel poster, **tap to play** (no autoplay), only if `media.reelHlsUrl`. Link `Back to the door ↑` · `ढोकातिर फर्कनुहोस् ↑` |
| **B6** the rest | 4.85–5.65 | Held `--ground` | Header mono `SOLD BY {LEGAL_NAME} · PAN {pan}` → `SOLD BY KALO DHAAGO PVT. LTD. · PAN 60xxxxxxx` (S4, before the footer). `index`: `{collection}` → `Winter 2081`; rows `04 Cargo pant, ripstop … NPR 3,900` (44 px, 7 rows); `All 12 on the rail →` · `र्‍याकका सबै 12 वटा →` |
| **B7** **the dusk moment** | 5.65–6.45 rise · 6.45–7.85 hold | Hard cut → K08 → rise to K09 (without frames: P6 moves down 39% vh, P5 1.9% vh; with C1 on T1/T2: frames). The parapet starts mid-screen and slides down to reveal the valley. At the hold the card covers the parapet, so the pot is seen only during the rise | **No DOM during the rise.** At hold, visit card on `--veil`, y 330–780: **shop-front photo** (owner's real photo, 4:3, 358×160 crop, untinted) captioned `THE REAL ONE: {STREET}` · `असली पसल: {street_ne}` **[NR]**; title `Same clothes, in person.` · `उही लुगा, पसलमै।`; `{address_line_1}, {city}` + `{landmark}` → `Second shutter after the Bishal Bazar gate.`; status line; `Sun–Fri 10:00–19:30 · Sat closed` · `आइत–शुक्र 10:00–19:30 · शनि बन्द`; `Sold by {legal_name}`; 2×2 buttons, 44 px: `Get directions` `Call the shop` `WhatsApp` `Viber` · `बाटो हेर्नुहोस्` `पसलमा फोन गर्नुहोस्` `WhatsApp` `Viber`. No photo → the card starts at y 430 |
| **B8** shutter down | 7.85–8.45 | Hard cut → K11, tint = now; P2 descends to rest | Shutter frontage: `Shutter down at 19:30. The website stays open.` · `सटर साँझ 19:30 मा झर्छ। वेबसाइट खुलै रहन्छ।` Other frontage: `Closing at 19:30. The website stays open.` · `पसल 19:30 मा बन्द हुन्छ। वेबसाइट खुलै रहन्छ।` Only if `rooms.atelier.enabled`: `Cut and sewn in {city}.` · `{city}मा काटेर सिलाइएको।` **[NR]** |
| **B9** footer | 8.45–9.45 | K11 holds (= B0 state) | Legal: `Sold by {legal_name} · PAN {pan}`; `An electronic invoice is issued for every order.` · `हरेक अर्डरमा विद्युतीय बिल दिइन्छ।`; `Returns within {returnDays} days of delivery. Complaints: {phone}.` · `डेलिभरी भएको {returnDays} दिनभित्र फिर्ता। गुनासो: {phone}`; rooms `01 Shutter · 02 Rail · 03 Tailor · 04 Counter · 05 Roof` (Tailor only with atelier) |

Home ≈ 9.45 screens ≈ 7,370 px. 3 stations, 1 detail cut, 7 hard cuts,
3 continuous moves.

### 1b. Traditional profile (rev 1.2), 390×780

Same B0, B2, B3 and dock as above; **fold** instead of roll-up in B1. The
estimate assumes the same section lengths; **V1 re-measures path 2** (to the
first rail piece), which is ≈ 0.8 screen longer.

| Beat | Scroll (screens, est.) | World | DOM |
|---|---|---|---|
| **B1** fold | open 0.00–0.40 · closed 0.00–0.30 | P2 drawn as two halves, clipped at the centre seam, each moving outward 1:1 with scroll | Band pinned |
| **B3** first garment | 0.45, hold 0.45–1.65 | K02 (textile light) | as streetwear |
| **B6** the register | 1.65–2.45 | Held `--ground` | `index` first: `{collection}` rows, `SOLD BY …` header. The rows link to pieces; nothing is a station |
| (B5b) up close | 2.45–3.25 | Held `--ground` | as streetwear (only with detail stills) |
| **B4** rail 1 | 3.25–4.45 | Hard cut → K04 `rail-b`, `collection[0]` | Dock; `02/12 · THE COLLECTION` |
| **B4a** the tailor's table | 4.45–5.25 (atelier only) | Hard cut → K06 plate, cols 1–5 desktop / full width phone | `offset-5-7` caption: `Cut and sewn in {city}.` · `{city}मा काटेर सिलाइएको।` **[NR]** No garment, no price |
| **B5** rail 2 | 5.25–6.45 | Hard cut → K03 `rail-a` pose 1, `collection[1]` | Dock; `03/12 · THE COLLECTION` |
| **B7–B8** | as streetwear (shifted) | as streetwear | B8 line follows the real shop's `frontage` |
| **B9** footer | last | K11 holds | `{colophon}` (if set) → every branch (name, hours summary, Directions) → rooms → legal |

Nav bar labels: `The collection · Visit us · Your bag` · `संग्रह · पसल आउनुहोस् · तपाईंको झोला` **[NR]**.

### The phone dock (182 px, y 598–780), every station

| y | Row | Content |
|---|---|---|
| 598–660 (62) | info | Name, text 14 px: Latin up to 2 lines (lh 1.3, 36 px); **Devanagari 1 line (lh 1.7, 24 px) + ellipsis**, full name in `aria-label` and on `/piece`. Value line, mono 11 px, always 1 line: `{fabric.composition} · {fabric.origin}` → `HANDLOOM KHADI · BHAKTAPUR` · `हाते तानको खादी · भक्तपुर` **[NR]**. Right: mono `ON THE DOOR` / `02/12` |
| 660–684 (24) | price | `NPR 4,850 · INCL. VAT · COD ✓` · `NPR 4,850 · भ्याट सहित · COD ✓`; stock folds in right-aligned, only when true: `3 left in M` · `M मा 3 वटा बाँकी` |
| 684–728 (44) | select | Colours (≤ 3 swatches, 44 px) and sizes (≤ 5 pills, 44 px) share **one row**; native radio inputs, so they select before hydration. Overflow → one `Colour ●+2` button opening a 280 ms sheet. This is how the name row gets 62 px instead of 18 |
| 728–772 (44) | act | `[Add to Bag]` `[{orderChannel}]` → `WhatsApp` or `Viber` (owner data) · `[झोलामा राख्नुहोस्]` `[WhatsApp मा अर्डर]` |
| 772–780 (8) | pad | (the 8 px the hook ruling took from the dock) |

## 2. Home, 1440×900 (differences only)

| Beat | World | DOM layout |
|---|---|---|
| B0–B2 | K01 desktop crop (28 mm, both neighbours' closed shutters cut by the edges); board DOM x 478–962, y 93–194 | Bar 56 px. Cover block bottom-left on `--ground`, cols 1–4 (x 60–520, y 600–860): status, cover 48 px, door row (96 px thumb), full-width-of-block 44 px button, cue, delivery |
| B3 | K02; garment x **0.50** (BIBLE rev 1.1), max 720 px tall, max 624 px wide and never under the dock (507 px at 1440: x 467–973) | Side dock on `--veil`, `clamp(18rem, 26vw, 24rem)` wide, one gutter from the right edge (x 1020–1394 at 1440): name 32 px, value line, price row, colours, sizes, buttons, `Details →` |
| B4 | K03 pose 0, x 0.36 | as B3 |
| B5 | K03 pose 1, x 0.62 (581–1205 at max width) | Mirrored `7/5`: side dock cols 1–4 (x 60–520); shadow falls right onto open wall |
| B5b | held `--ground` | `detail-strip`, 4 stills at equal height (reel poster first if present) |
| B6 | held `--ground` | Sold-by header; `index`, 2 columns × 5 rows |
| B7 | K08→K09 desktop crop | Visit card cols 8–12 on `--veil`, y 120–780, shop-front photo 4:3 at 520×390 on top; valley open on the left 60% |
| B8–B9 | K11 | Colophon left, legal right |

## 3. Other routes (brief)

- **`/collection/[slug]`**: K05 hold 0.8, `{collection}` + mono
  `12 PIECES · NPR 2,450–6,800` (server range). Then a hard cut per piece
  alternating `rail-a`/`rail-b`, each with the full dock. End: `That's the
  whole rail.` · `र्‍याकमा यति नै हो।` + `Back to the door →` ·
  `ढोकातिर फर्कनुहोस् →`.
- **`/piece/[slug]`**: K02 `door` station with this piece and the full dock.
  Below on hard cuts: owner reel (tap to play), `detail-strip`,
  fabric/fit/care, size chart, delivery by district band, legal. Deep links
  start here, with no shutter.
- **`/atelier`** (only if `rooms.atelier.enabled`): K06 + owner process copy,
  e.g. `Hemmed by the door, where the light is.` ·
  `ढोका छेउ, उज्यालोमा सिलाइएको।` **[NR]**
- **`/bag`**: K07 as a 30%-height band; plain DOM below. Empty: `Nothing on
  the counter yet.` · `काउन्टरमा अहिलेसम्म केही छैन।` Primary: `Send the bag
  on {orderChannel}` · `पूरै झोला {orderChannel} मा पठाउनुहोस्`.
- **`/visit`**: K01 at the **real** state (100% if open, 0% if closed), then
  B7's card with the real shop-front photo first.
- **`/back-room`**: K10, secrets only.

## 4. Timed paths (390×780; estimates, V1 measures on the device)

Model:
- Slow 4G ≈ 190 KB/s, 150 ms RTT, 0.65 s connection setup.
- Pre-3D JS 150 KB gz downloads in parallel with the LCP images, then
  ≈ 1.0 s hydration.
- Loading order as in BIBLE §7; byte counts per ADR 0008 (BIBLE §6).
- In-app browser (TikTok/Instagram/Facebook) `wa.me` hand-off is
  **unverified** (CROSS_REVIEW); V1 tests it.

**Load timeline (from navigation):**

| t (s) | Event |
|---|---|
| 0.95 | HTML in (≈ 25 KB). Band text paints at FCP ≈ 1.2 s: **hero name and price are on screen before LCP** |
| ≈ 2.4 | LCP: P1 + P2 + font + 4 KB thumb (174 KB) |
| ≈ 2.65 | Pre-3D JS downloaded |
| ≈ 3.4 | P3 + hero cut-out + baked shadow (158 KB) loaded (preloaded at LCP) |
| ≈ 3.65 | Hydrated (Add to Bag live; sizes already worked as native radios) |
| ≈ 4.4 | Hero stock in (`no-store`, high priority, 0.75 s) |

| Path | Steps | Order intent: after first garment / after navigation |
|---|---|---|
| **0: button** (fastest) | Reads band 0.6 → taps `Straight to the clothes` at 3.0 (a native anchor, so it works before hydration) → B3; garment fades in 280 ms at 3.4 → looks 2.0 → `M` at 5.4 → `WhatsApp` at 6.2 | **2.8 s / 6.2 s** |
| **1: scroll** | Flick at 3.0 → shutter (0.40 screen) → cut, B3 at 3.5 (cut-out ready at 3.4) → looks 2.5 → `M` at 6.0 (stock in) → `WhatsApp` at 6.8 | **3.3 s / 6.8 s** |
| **2: third piece → Bag** | B3 at 3.5 → flick 5.0 → B4 at 5.2 (P4 + c[0] prefetched at 3.5, done ≈ 4.3) → flick 6.4 → B5 at 6.6 (c[1] prefetched at 5.2, done ≈ 5.6) → looks 2.0 → `L` at 8.6 → `Add to Bag` at 9.4 | **5.9 s / 9.4 s** |
| **3: details** | B3 at 3.5 → taps garment at 5.5 → `/piece` (RSC prefetched on entry; P3 cached; same station, so the garment doesn't move) at 5.8 → swipes details 2.0 → `M` at 8.6 → `WhatsApp` at 9.4 | **5.9 s / 9.4 s** |
| **Worst case** | Path 3, size gone: dock reads `The M is gone. The L runs a thumb larger; we'd take it.` (from `fit.sizeTipOut`), pill struck through → `L` +2.0 s | **7.9 s / 11.4 s** |
| **21:00** | Same as Paths 0–3 (closed rise 0.30 + 0.15 hold; the cut is still at 0.45) | same |

Every path from first garment to order intent is ≤ 12 s, with ≥ 4.1 s margin.
If the shopper taps the order button before hydration, WhatsApp still opens:
with the optional `/order/whatsapp` endpoint it carries the chosen size,
otherwise `size: I'll confirm`. `Add to Bag` shows `One moment…` until
hydrated. Typically it is live before the first garment lands (3.65 vs 3.5).

## 5. The opening in T0, reduced motion and no-JS

| Mode | Opening | Shutter | Stations | Roof | Commerce |
|---|---|---|---|---|---|
| **T0 with JS** (Save-Data, WebGL blocked, weak GPU) | Identical B0, 292 KB before `load` (ADR 0008 counting) | CSS `translateY` of P2 bound to `--p` | `<img>` garment + baked shadow `<img>` at manifest vw/vh; no settle | P5/P6 CSS parallax | Full |
| **Reduced motion** | B0 identical | Never animates; shown at the real rest. The first scroll or button is a 200 ms opacity cross-fade to B3 | Cuts become 200 ms cross-fades | K09 still | Full |
| **No JS** | B0 identical except: no tint (the inline script doesn't run), status line replaced by `ORDERS ANY TIME · {weekly hours}` (no "open now" from a cached page) | At 0%. If `animation-timeline: scroll()` is supported it rises in pure CSS; otherwise B3 follows on scroll | Full-viewport sections: plate + garment + shadow `<img>` at CSS % | K09 still | Size pills are per-size `<a href="https://wa.me/…">` links; order button sends `size: I'll confirm`; `Add to Bag` not rendered; legal and address in full |

All of them open on the same thing: her board, her street, the door piece
with its price, and a button to it.
