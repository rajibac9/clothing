# Frontend Reverse-Engineering Specification & Implementation Blueprint

**Reference Video:** `Fable 5.2 built a fashion store that works like a real clothing rack` (`720×1280`, 30 fps, `24.73s`)  
**Concept Storefront:** HALE Studio (`hale.studio` / `studio.smartduke.com`)  
**Confirmed Reference Stack:** `Next.js` (App Router), `TypeScript`, `Tailwind CSS`, `GSAP` *(also ships as a standalone Plain HTML distribution)*

---

## Evidence Legend & Exclusions

- **[Observed]** — Directly visible in the video frames or stated in the audio/on-screen overlays.
- **[Inferred]** — Engineering interpretation for details not explicitly shown in the video (e.g., exact hex values, font files, easing curves, tablet breakpoints, and unshown drawers/modals).
- **Non-UI Video Artifacts (Do Not Build):**
  - The translucent white circular dot inside the iPhone frame (`00:08.50–00:24.30`) is a screen-recording touch indicator, not a website component.
  - Browser window chrome (`hale.studio`), the iOS status bar, and floating promo headlines (`Fable 5.2 built`, `Built with`, `Comment "CODE"`) are presentation wrappers outside the storefront.

---

## 1. Scene-by-Scene Breakdown (00:00.00 – 00:24.73)

| Timestamp | Viewport(s) | Overlay / Audio Context | Observed Website State & Visual Actions |
| :--- | :--- | :--- | :--- |
| **`00:00.00 – 00:00.50`** | Desktop | *"Fable 5.2 built / A Clothing Rack"* | Warm off-white studio canvas. An angled perspective rail rod spans the upper-left/center. Right-column metadata for `Hoodie in Oat` begins fading in from low opacity. |
| **`00:00.75 – 00:01.50`** | Desktop | *"fashion store that works like a real clothing rack"* | Garment #1 (`Hoodie in Oat`) appears on its hanger (`00:00.75`). Garments #2–#7 populate tightly bunched behind it along the diagonal rod (`00:01.00–00:01.50`). |
| **`00:01.75 – 00:02.25`** | Desktop | — | **Hero Reveal:** Garment #1 scales up and glides forward-left into the hero slot while fanning out the remaining queue behind it. Right-hand copy reaches 100% opacity. |
| **`00:02.50 – 00:03.50`** | Desktop | *"Flip through it..."* | Advances `#01 → #02` (`Overshirt in Bone`). The Hoodie exits left, the Overshirt glides into the hero slot, and the right column crossfades mid-transition (`00:02.50`). |
| **`00:04.00 – 00:05.75`** | Desktop | *"...lift a piece off..."* / Overlay: *"Take one off / Turn it around"* | Advances `#02 → #03` (`Camp Shirt in Stone`). At `00:04.00`, the Overshirt exits past the left edge while the Camp Shirt scales into the hero position (`00:04.50`). |
| **`00:06.00 – 00:06.50`** | Desktop | *"Turn it around"* | **Lift-Off Transition:** The rail rod and unselected garments fade out (`~25%` ghosted opacity at `00:06.00`). The Camp Shirt enlarges and centers on the left. The right panel crossfades to the product detail view (`Back to the rail` button, sizes `XS–XL`, solid dark `Add to bag` CTA, and spec table). |
| **`00:06.75 – 00:07.50`** | Desktop | — | Detail view settles on `Front`. The `Front \| Back` segmented pill sits bottom-left beneath the garment. Size `M` appears selected via a heavier/darker border. |
| **`00:07.75 – 00:08.25`** | Desktop | *"...and drop it in the bag."* | **3D Garment Flip:** The shirt rotates on its vertical Y-axis, compressing edge-on (`00:07.75`) before revealing a distinct back photograph (`00:08.00–00:08.25`). The toggle switches to `Back`. *(Bag drawer opening is not shown.)* |
| **`00:08.50 – 00:10.75`** | Desktop + Mobile | *"On desktop and mobile."* / *"Desktop + Mobile"* | iPhone mockup enters from bottom-right (`00:08.50`). **Mobile** steps through `#01 Hoodie in Oat` → `#02 Overshirt in Bone` (`00:10.00`) → `#03 Camp Shirt in Stone` (`00:10.50`). **Desktop** flips back to `Front` (`00:08.75`) and returns to the angled rack (`00:10.00–00:10.75`). |
| **`00:11.00 – 00:13.33`** | Desktop + Mobile | *"Built with Next.js, TypeScript, Tailwind and GSAP"* + stack chips | **Desktop** cycles through `#04 Chore Jacket in Olive` (`00:12.00`), `#05 Overcoat in Charcoal` (`00:12.66`), and `#06 Cable Knit` (`00:13.00`, navy). **Mobile** lifts off `#03 Camp Shirt in Stone` into the stacked detail view (`00:11.50–00:13.33`). |
| **`00:13.33 – 00:15.20`** | Desktop + Mobile | — | **Desktop** transitions into the **Lookbook ("One man, eight pieces.")**, stepping from `Hoodie in Oat` (`00:13.66`) to `Overshirt in Bone` (`00:14.66`). **Mobile** returns to the rack (`00:14.00`) and jumps to `Cable Knit` (`00:15.00`). |
| **`00:15.33 – 00:17.20`** | Desktop + Mobile | *"It also ships as / Plain HTML"* | Both viewports display **Lookbook ("One man, eight pieces.")**, swapping upper garments over a fixed full-body studio model: `Overshirt` (`00:15.33`) → `Camp Shirt` (`00:15.66–00:16.33`) → `Chore Jacket` (`00:16.66–00:17.00`). Mobile reveals a garment gliding in from the right (`00:15.66`) and a floating white hotspot pill near the sleeve (`00:17.00`). |
| **`00:17.33 – 00:18.50`** | Desktop + Mobile | *"Download the code / Your own images"* | **Wordmark Mask Zoom:** `"Cut once."` sits above an oversized bold **`HALE`** wordmark (clipped to reveal a sunlit atelier photo), with `"Worn for years."` below (`00:17.33–00:17.66`). Scrolling scales the mask up off-center through the letter **`A`** (`00:18.00–00:18.33`) as top/bottom headlines fade out. |
| **`00:18.66 – 00:19.75`** | Desktop + Mobile | — | Full-bleed sunlit atelier photograph (model in rust overshirt beside a wooden tailor's table and rack). At `00:19.62–00:19.75`, a bottom dark scrim and white overlay text (`Cut once. / Worn for years.`, short body copy, dark pill CTA) fade in. |
| **`00:19.87 – 00:20.12`** | Desktop + Mobile | — | **Horizontal Lookbook Gallery:** `"Clothes for ordinary days."` pinned left on desktop (lead slide on mobile), paired with staggered-height portrait cards (navy cable knit with mug, oat hoodie, black jacket, stone camp shirt, and partial fifth card). |
| **`00:20.25 – 00:21.66`** | Desktop + Mobile | — | **Closing Flat Rack + Newsletter:** Arrives on a straight, edge-to-edge rod (`00:20.37–00:20.66`, initially empty) above `"Hear when the rail changes."` Mobile micro-copy reads: `THAT'S THE WHOLE RAIL · 08 PIECES. / DRAG ANY PIECE · OR TAP TO OPEN IT`. At `00:21.00–00:21.66`, all 8 garments drop downward onto the rod left-to-right with visible motion blur (`00:21.33`). |
| **`00:22.00 – 00:23.33`** | Desktop + Mobile | *"Comment 'CODE' for the source code · studio.smartduke.com"* | The 8-piece summary rail rests above the centered newsletter signup (`Your email` pill input + dark `Sign up` button). Mobile pointer hovers toward the input (`00:23.00`); no submit confirmation is shown. |
| **`00:23.33 – 00:24.73`** | Desktop + Mobile | — | **Dark Editorial Footer:** Matte near-black surface featuring a 4-column link grid (`SHOP`, `STUDIO`, `HELP`, `VISIT`; 2×2 on mobile), a monumental photo-masked `HALE` wordmark with subtle studio texture inside the glyphs, copyright/disclaimer text (`© 2026 HALE Studio`), and a `Back to the rail ↑` anchor. |

---

## 2. Layout, Spacing, Typography & Visual Hierarchy

### Spatial Grid & Rhythm
- **Seamless Canvas Philosophy [Observed]:** No boxed SaaS cards, no rounded grey containers, and no hard UI drop-shadows. The entire light storefront flows edge-to-edge across one unbroken warm studio sweep (`100vw`).
- **Desktop Proportions & Margins [Inferred]:**
  - Outer horizontal gutter: `clamp(24px, 4vw, 56px)`.
  - Sticky top header height: `~56–64px`.
  - Hero Rack split: `~62%` left interactive stage (angled rail + garments) / `~38%` right editorial info panel.
  - Detail View split: `~55–58%` left isolated garment stage / `~42–45%` right purchase column (`max-width: 440px`).
  - Lookbook (`One man, eight pieces.`): 3-column asymmetric layout — left copy/item readout (`~30%`), center model cutout (`~40%`), right breathing space/ghosted queue (`~30%`).
  - Editorial Strip (`Clothes for ordinary days.`): Pinned left title block (`~28%`) + horizontal staggered portrait track (`~72%`, overflowing right).
  - Section vertical rhythm: Full-viewport (`100svh`) stages for Hero Rack, Lookbook, Mask Zoom, and Editorial Gallery; generous padding (`80px–120px` desktop, `56px–72px` mobile) for Newsletter and Footer.

### Typography System
Exact font files are not identified in the video. Pair variable fonts that match the observed editorial character and expose them via CSS variables:

| Role | Observed Style | Recommended Match [Inferred] | Scale (Desktop / Mobile) | Weight / Tracking / Leading |
| :--- | :--- | :--- | :--- | :--- |
| **Nav Brand Wordmark** | Wide-tracked geometric uppercase sans | `Inter`, `DM Sans`, or `Geist` | `12–13px` / `12px` | `500–600`, `tracking: 0.30em` |
| **Editorial Display Headings** | High-contrast serif mixing upright roman + italic emphasis (`Hoodie` *`in Oat`*, `Cut once.` *`Worn for years.`*) | `Cormorant Garamond`, `Instrument Serif`, or `Newsreader` | Hero/Detail: `clamp(40px, 4.5vw, 68px)`<br>Lookbook/Newsletter: `clamp(34px, 3.8vw, 56px)`<br>Mobile: `30–38px` | `300–400`, `line-height: 0.98–1.05`, `letter-spacing: -0.02em` |
| **Cutout Mask Wordmark (`HALE`)** | Ultra-bold condensed/tight grotesque uppercase used as image clip mask | `Inter Tight`, `Geist`, or `Helvetica Neue` | `clamp(96px, 23vw, 340px)` | `800–900`, `line-height: 0.82`, `tracking: -0.04em` |
| **Body & Descriptions** | Clean neutral neo-grotesque sans, warm muted ink | `Inter` or `Geist` | `13–15px` (max `42ch`) | `400`, `line-height: 1.55` |
| **Indices & Micro-Labels** | Tabular monospace/tracked caps (`01 / 08`, `FABRIC`, `SHOP`) | `IBM Plex Mono` or `JetBrains Mono` | `10–11px` | `400–500`, `tracking: 0.14–0.18em`, `tabular-nums` |
| **Buttons & Controls** | Compact sentence-case or uppercase sans (`Add to bag`, `Front \| Back`, `Sign up →`) | `Inter` or `Geist` | `12–13px` | `500` |

### Visual Hierarchy
1. **Primary:** Photorealistic garment cutouts and studio model photography (`45–65%` visual weight).
2. **Secondary:** Dual-style serif headline pairing upright product noun with italic colorway modifier.
3. **Tertiary:** Solid dark CTA button (`Add to bag`, `Sign up`) or minimal underlined/pill link (`View details →`, `Back to the rail`).
4. **Ambient:** Monospace counters (`01 / 08`), hairline dividers, shipping micro-copy, and footer disclaimers.

---

## 3. Color Palette, Backgrounds, Shadows & Textures

*(All hex values are **[Inferred]** approximations sampled visually from the compressed 720p video. Store them as CSS custom properties for instant brand re-theming.)*

```css
:root {
  /* Light Studio Canvas */
  --bg-canvas: #edeae3;           /* Warm alabaster / bone seamless paper */
  --bg-canvas-highlight: #f4f2ec; /* Soft radial lift behind garments */
  --bg-surface-subtle: #e5e1d8;   /* Subtle hover / inset tint */

  /* Dark Footer Surface */
  --bg-footer: #111110;           /* Matte charcoal-black / obsidian */

  /* Ink & Typography */
  --ink-primary: #1a1917;         /* Deep warm charcoal */
  --ink-secondary: #5e5a52;       /* Muted warm slate */
  --ink-tertiary: #847e75;        /* Micro-labels, captions, disabled */
  --ink-inverse: #eae6de;         /* Primary text on dark footer */
  --ink-inverse-muted: #8a857c;   /* Secondary text on dark footer */

  /* Borders & Hairlines */
  --line-subtle: rgba(26, 25, 23, 0.14);
  --line-strong: rgba(26, 25, 23, 0.42);
  --line-inverse: rgba(234, 230, 222, 0.16);

  /* Actions & Hardware */
  --btn-bg: #141312;
  --btn-fg: #f4f1ec;
  --rail-metal: #2d2c29;          /* Thin matte gunmetal rod */
  --scrim-atelier: linear-gradient(
    to top,
    rgba(16, 15, 13, 0.62) 0%,
    rgba(16, 15, 13, 0.18) 45%,
    transparent 100%
  );
}
```

- **Background Lighting [Observed]:** The canvas replicates a photographer's warm cyclorama wall — soft radial illumination behind the active garment with gentle vignette falloff toward the edges.
- **Shadows [Observed]:** No card drop-shadows. Garments carry soft directional drop-shadows (`filter: drop-shadow(...)` or baked transparent PNG shadows) cast down and right onto the backdrop, softening as garments recede down the rail.
- **Textures [Observed / Inferred]:**
  - *Observed:* Tactile woven garment fabrics, sunlit plaster/wood grain in the atelier image, and a subtle low-key studio texture masked inside the dark footer `HALE` wordmark (`00:24.00–00:24.33`).
  - *Inferred enhancement:* Optional fixed SVG grain overlay (`opacity: 0.025`, `pointer-events: none`) for subtle editorial print warmth.

---

## 4. Animations, Transitions & Timing Specifications

Timings are derived from timestamped video frames (`0.25s–0.33s` sampling); exact easing curves are **[Inferred]** physics approximations.

| Animation | Trigger | Observed Behavior & Timing | Recommended GSAP Strategy |
| :--- | :--- | :--- | :--- |
| **1. Initial Rail Entrance** (`00:00.00–00:02.25`) | Page load | Rail rod visible (`0.0s`); garment #1 drops on bar (`0.75s`); #2–#7 populate bunched right (`1.00–1.50s`); #1 glides forward-left while fanning queue out (`1.75–2.25s`). Right panel fades in `0.0–1.0s`. | Master `gsap.timeline()`: rod `scaleX: 0→1` (`0.5s`, `power2.out`) → staggered hanger drop (`y: -40→0`, `opacity: 0→1`, `stagger: 0.06s`) → active slot spread (`0.7s`, `power3.out`). |
| **2. Rack Step / Flip** (`00:02.50–00:05.00`) | Arrow click / pointer drag / wheel | Active garment slides left off-screen (`~0.55–0.70s`), next garment scales up and slides down-left along the diagonal rail vector; queue shifts forward one slot; info column crossfades (`opacity`, slight `y` lift). | Compute deterministic slot transforms `(x, y, scale, zIndex, opacity)` from `slotOffset = index - activeIndex`. Animate with `gsap.to(..., { duration: 0.72, ease: 'power3.inOut' })`. Add subtle pendulum hook sway (`rotateZ: ±2.5°`, `transformOrigin: '50% 0%'`, `elastic.out(1, 0.45)`). |
| **3. Lift Off / Return to Rail** (`00:06.00–00:06.50`, `00:10.00–00:10.50`) | Click garment / `View details` / `Back to the rail` | Rail rod and inactive garments fade out (`~0.35s`). Active garment lifts cleanly into the larger isolated detail slot (`~0.55–0.65s`). Right metadata crossfades simultaneously. | Use GSAP **`Flip`** (or shared coordinate interpolation) from the active rail bounding box to the Detail stage slot. Fade unselected items to `opacity: 0` (`power2.out`). Reverse on close. |
| **4. 3D Front / Back Turn** (`00:07.50–00:08.25`) | `Front \| Back` toggle *(or drag [Inferred])* | Garment rotates around its vertical Y-axis, narrowing edge-on at `00:07.75` and revealing the back photo by `00:08.00–00:08.25` (`~0.55–0.70s` total). | Wrap in `perspective: 1200px` + `transform-style: preserve-3d`. Animate `rotateY: 0 → 180` (`0.65s`, `power2.inOut`) with front/back faces using `backface-visibility: hidden` (back face pre-rotated `180deg`). |
| **5. Lookbook Outfit Swap** (`00:13.66–00:17.00`) | Next/Prev / horizontal drag | Base studio model stays fixed while the incoming garment glides/scales from the faint right ghost preview onto the torso (`00:15.66` mobile) and the outgoing piece exits left (`~0.55–0.65s`). Bottom-left text updates synchronously. | Maintain 3 anchored layers: `leftGhost`, `activeOnModel`, `rightGhost`. Animate `x`, `scale`, and `opacity` with `power3.out` (`0.6s`). Requires exact pixel-aligned garment PNGs. |
| **6. Wordmark Mask Zoom Portal** (`00:17.33–00:19.75`) | Vertical scroll (`ScrollTrigger` scrubbed) | Pinned viewport: top/bottom headlines fade out while clipped `HALE` wordmark scales up exponentially from letter **`A`** (`transform-origin ~38% 50%`), revealing the full-bleed atelier image (`00:18.33–00:18.66`). Bottom scrim/copy fades in from `00:19.62–00:19.75`. | `gsap.timeline({ scrollTrigger: { trigger, start: 'top top', end: '+=200%', pin: true, scrub: 0.6 } })`. Scale SVG `<clipPath>` text/path from `1` → `~26–32`. Reveal bottom CTA at timeline progress `0.78–1.0`. |
| **7. Horizontal Editorial Strip** (`00:19.87–00:20.12`) | Vertical scroll (`ScrollTrigger` scrubbed) | Left heading stays pinned on desktop while staggered-height portrait cards translate horizontally. | `scrollTrigger: { pin: true, scrub: 0.8, end: () => '+=' + (track.scrollWidth - container.clientWidth) }`. Mobile can use native `scroll-snap-type: x mandatory` or scrubbed translate. |
| **8. Closing Flat Rack Cascade** (`00:20.66–00:21.66`) | Scroll into viewport (`once: true`) | Flat rail starts bare (`00:20.66`). All 8 garments drop vertically downward left-to-right onto the bar (`~0.8–1.0s` total with visible motion blur at `00:21.33`). | `ScrollTrigger.create({ once: true, start: 'top 78%' })` firing `gsap.from(items, { y: -160, opacity: 0, duration: 0.65, stagger: 0.06, ease: 'power3.out' })`. |

---

## 5. Product Interactions & User Flows

### Directly Observed in Video
- **Sequential Rack Browsing:** Stepping through items `01 / 08` → `08 / 08` updates both the hanging garment stack and the editorial metadata column in sync.
- **Lift-Off Detail View:** Clicking a garment isolates it in the detail layout; `Back to the rail` returns to the rack.
- **Front / Back Turn:** Segmented pill toggle (`Front | Back`) drives the Y-axis flip between front and back garment imagery.
- **Size Selector:** 5-box row (`XS`, `S`, `M`, `L`, `XL`); selected size (`M`) displays a heavier active border.
- **Lookbook Garment Swapping:** Cycles garments across a fixed studio model figure; mobile displays a floating white hotspot tag near the sleeve (`00:17.00`).
- **Visible Controls:** `Add to bag` button, `Size guide` link, `View details` / `View piece` pills, `Your email` + `Sign up` form, footer navigation links, and `Back to the rail ↑`.

### Assumed / To Build (Not Shown in Video)
- **Cart Drawer & State:** Adding an item to the bag and incrementing `Bag 0` → `Bag 1` is not shown on screen. Build a slide-over editorial cart drawer (size, quantity stepper, remove, subtotal, checkout CTA) persisted in `localStorage` via React Context or Zustand.
- **Size Guide Modal:** Link is present without modal footage. Build a clean modal/drawer displaying a garment measurement table with `cm / in` toggle.
- **Mobile Navigation Drawer:** Hamburger `=` icon is visible; its opened state is not shown. Build a full-screen overlay menu with `Rail`, `Lookbook`, `Studio`, and `Bag`.
- **Closing Flat Rack Interaction:** On-screen micro-copy states `"DRAG ANY PIECE · OR TAP TO OPEN IT"`. Wire drag-scrubbing and tap-to-open (either jumping to that garment's Detail overlay or scrolling back to the hero rail at that index).
- **Newsletter Form Confirmation:** Add email validation and an inline confirmation message (`"You're on the list."`).
- **Rack Drag, Wheel & Keyboard Physics:** Wire pointer drag (`onPointerDown/Move/Up`), horizontal wheel, `ArrowLeft`/`ArrowRight`, `Enter` (lift garment), and `Escape` (close detail/drawer).

---

## 6. Responsive Layouts: Desktop, Tablet & Mobile

| Section | Desktop (`≥ 1024px`) [Observed] | Tablet (`768px – 1023px`) [Inferred] | Mobile (`< 768px`) [Observed] |
| :--- | :--- | :--- | :--- |
| **Header Nav** | Left `HALE` · Center `Rail`, `Lookbook`, `Studio` · Right `Bag [0]` | Same if uncluttered, or collapse center links into `=` below `900px` | Left `HALE` · Right `Bag [0]` + `=` hamburger |
| **Hero Rack** | 2-col asymmetric (`~62%` angled rail / `~38%` info panel). Bottom-left caption, bottom-right `← 01 / 08 →` | Tighter 2-col (`58% / 42%`) or portrait stack (`55%` rail / `45%` metadata) | Vertical stack: top `~60%` angled rail; bottom `~35%` compact index, title, price, `View details →`, centered `← 01 / 08 →` |
| **Detail View** | 2-col: left garment + `Front \| Back` pill; right `Back to the rail`, title, desc, `XS–XL`, `Add to bag`, specs | Tighter 2-col (`50% / 50%`), garment scaled `~85%` | Vertical stack: `← Back to the rail` → centered garment → `Front \| Back` pill → purchase panel + shipping line |
| **Lookbook** | 3-col: left heading/active item · center model + ghosted neighbors · right breathing room | 2-col: left heading/info (`38%`), right model (`62%`) | Stacked: top heading → center model with peeking side ghosts + hotspot pill → bottom title/price + `View details` pill |
| **Wordmark Mask Zoom** | Full-width `HALE` lockup (`clamp` up to ~340px); full-bleed landscape atelier photo | Scaled via `vw` (`~22vw`); `object-cover object-center` | Fits `~90vw`; mobile atelier crop focused on model (`object-position: 50% 20%`) |
| **Editorial Strip** | Pinned left heading + right scrolling staggered portrait cards | Narrower pinned left heading (`32%`) + cards track (`68%`) | Heading as lead slide above horizontal swipe/snap portrait cards |
| **Closing Flat Rack** | All 8 garments evenly spaced across full width | All 8 slightly tighter (`scale ~0.85`) or gentle horizontal scroll | All 8 packed closely across width (allow horizontal pan on `<375px` viewports) |
| **Footer** | 4-column grid (`SHOP`, `STUDIO`, `HELP`, `VISIT`) + full-width textured `HALE` + bottom row | Compact 4-column or 2×2 grid | **2×2 link grid** (`SHOP \| STUDIO`, `HELP \| VISIT`) + oversized textured `HALE` + stacked copyright & `Back to the rail ↑` |

---

## 7. Component Hierarchy & Data Architecture

Isolate brand identity, color tokens, and catalog records into configuration modules so replacing `brand.config.ts` and `catalog.ts` adapts the entire storefront without editing animation logic:

```text
src/
├── app/
│   ├── layout.tsx               # Fonts, theme tokens, optional subtle grain layer
│   ├── globals.css              # Tailwind config + CSS vars + 3D perspective utilities
│   └── page.tsx                 # Page section orchestration & shared UI state
├── data/
│   ├── brand.config.ts          # Brand name, wordmark, nav/footer links, copy, theme palette
│   ├── catalog.ts               # Typed array of 8 Garment records & asset paths
│   └── lookbook.ts              # Editorial gallery cards & atelier hero overlay copy
├── components/
│   ├── layout/
│   │   ├── Header.tsx           # Sticky minimal bar (wordmark, nav, BagBadge, menu trigger)
│   │   ├── MobileMenu.tsx       # [Assumed] Full-screen mobile nav overlay
│   │   ├── CartDrawer.tsx       # [Assumed] Slide-over shopping bag drawer
│   │   └── Footer.tsx           # Dark 4-col/2×2 grid + TexturedWordmark + BackToRail
│   ├── rack/
│   │   ├── RackStage.tsx        # Hero section combining PerspectiveRail + GarmentInfoPanel
│   │   ├── PerspectiveRail.tsx  # Diagonal rod + pointer-drag/wheel queue positioning engine
│   │   ├── HangingGarment.tsx   # Hanger + garment image + hook pivot sway + shadow
│   │   ├── GarmentInfoPanel.tsx # Counter, SplitSerifTitle, specs, price, CTA
│   │   ├── RailControls.tsx     # Bottom-left caption + `← 01 / 08 →` stepper
│   │   └── FlatSummaryRack.tsx  # Closing flat 8-piece rod with cascade drop ScrollTrigger
│   ├── detail/
│   │   ├── GarmentDetailOverlay.tsx # Lift-off fixed overlay (desktop split / mobile stack)
│   │   ├── GarmentTurner3D.tsx  # Perspective Y-axis flip viewer (toggle + drag)
│   │   ├── FrontBackToggle.tsx  # Segmented `Front | Back` pill toggle
│   │   ├── SizeSelector.tsx     # 5-box hairline selector (`XS–XL`) + SizeGuide trigger
│   │   └── SpecTable.tsx        # Hairline-divided key/value spec table
│   ├── editorial/
│   │   ├── LookbookSwapper.tsx  # Fixed model + gliding garment overlay transitions
│   │   ├── WordmarkMaskZoom.tsx # Pinned ScrollTrigger SVG clipPath zoom through focal letter
│   │   ├── EditorialGallery.tsx # Pinned horizontal staggered portrait card strip
│   │   └── NewsletterBand.tsx   # Centered serif prompt + pill email input + Sign up CTA
│   └── ui/
│       ├── SplitSerifTitle.tsx  # `<Title primary="Camp Shirt" italic="in Stone" />`
│       ├── MonoLabel.tsx        # Tracked tabular micro-label
│       └── PillButton.tsx       # Solid dark / hairline ghost / arrow variants
├── hooks/
│   ├── useStorefront.ts         # activeRackIndex, detailGarmentId, bag items, drawer flags
│   └── usePointerDragStep.ts    # Pointer drag threshold + velocity handler
└── public/assets/
    ├── garments/[slug]/{front,back,on-model}.webp
    ├── model/base-figure.webp
    └── editorial/{atelier-hero,card-01..05,footer-texture}.webp
```

### TypeScript Data Schema
```ts
export interface GarmentSpec {
  label: string;       // e.g. "Fabric", "Fit", "Care"
  value: string;       // e.g. "420 gsm organic cotton"
}

export interface Garment {
  id: string;
  index: string;       // "01" .. "08"
  slug: string;        // "camp-shirt-stone"
  name: string;        // "Camp Shirt"
  colorLabel: string;  // "in Stone"
  category: string;    // "Shirting"
  price: number;
  currency: string;    // "USD" | "EUR" | etc.
  description: string;
  sizes: Array<'XS' | 'S' | 'M' | 'L' | 'XL'>;
  shippingNote: string;
  specs: GarmentSpec[];
  assets: {
    frontCutout: string;     // Transparent WebP/PNG with hanger (locked hook anchor!)
    backCutout: string;      // Transparent WebP/PNG with hanger (identical anchor!)
    sideEdgeCutout?: string; // Optional edge slice for 90° midpoint smoothness
    onModelOverlay: string;  // Transparent WebP/PNG matched pixel-for-pixel to base model
    rackOffsetY?: number;    // Fine-tune hanger hook alignment on rod (px)
  };
}
```

### Observed Catalog Inventory (Placeholder Reference)
1. `01 / 08` — **Hoodie** *in Oat* **[Observed]**
2. `02 / 08` — **Overshirt** *in Bone* **[Observed]**
3. `03 / 08` — **Camp Shirt** *in Stone* **[Observed]**
4. `04 / 08` — **Chore Jacket** *in Olive* **[Observed]**
5. `05 / 08` — **Overcoat** *in Charcoal* **[Observed]**
6. `06 / 08` — **Cable Knit** *(navy blue)* **[Observed piece / Inferred suffix]**
7. `07 / 08` — Rust / terracotta overshirt **[Observed visually / Name inferred]**
8. `08 / 08` — Black short zip/field jacket **[Observed visually / Name inferred]**

---

## 8. Scroll Behavior & Navigation

- **Vertical Flow:**
  1. `Hero Rack` (`#rail`) — `100svh` interactive stage. Drive steps primarily via arrows, pointer drag, and optional horizontal wheel so normal vertical page scrolling never gets trapped on mobile.
  2. `Lookbook Swapper` (`#lookbook`) — `~100svh` interactive outfit swapper.
  3. `Wordmark Mask Zoom` (`#atelier`) — Pinned `ScrollTrigger` section (`~250–300vh` scrubbed).
  4. `Horizontal Editorial Strip` (`#stories`) — Pinned `ScrollTrigger` horizontal track sized to overflow width.
  5. `Closing Flat Rack + Newsletter` (`#pieces` / `#newsletter`) — Normal flow with one-shot drop-cascade entrance.
  6. `Dark Footer` — Normal flow with `Back to the rail ↑` smooth scroll-to-top anchor.
- **Sticky Header & Overlay Isolation:** Header stays sticky top with a soft bone background wash past the hero. `GarmentDetailOverlay` renders `fixed inset-0 z-50` while locking `body` scroll so scroll position underneath is preserved.
- **Smooth Scroll [Inferred]:** Optional `Lenis` synced with `gsap.ticker.add` for editorial inertia on scrubbed sections; disable automatically under `prefers-reduced-motion: reduce`.

---

## 9. Assets Required & Behavioral Constraints

Visual polish depends heavily on consistent photography and pixel-locked registration:

| Asset | Count (8-Piece Rack) | Specs & Format | Critical Constraint |
| :--- | :--- | :--- | :--- |
| **Front Cutouts (on hanger)** | 8 | Transparent `WebP`/`PNG`, `1200×1500` (`4:5`) | Every image **must** share identical canvas dimensions with the inner top curve of the hanger hook anchored at the exact same `(x, y)` coordinate (e.g., `x: 50%, y: 6%`). |
| **Back Cutouts (on hanger)** | 8 | Transparent `WebP`/`PNG`, `1200×1500` (`4:5`) | Identical hook anchor, focal length, and lighting direction as the front cutout for seamless Y-axis flipping. |
| **Side-Profile Slice** *(Optional)* | 8 | Narrow transparent `WebP`/`PNG` | Only required if upgrading from pure CSS 3D flip to a multi-frame turntable sequence. |
| **Base Studio Model Figure** | 1 | `WebP`/`PNG`, `1200×1600` (`3:4`), transparent or matched `#edeae3` background | Relaxed straight pose wearing versatile neutral trousers and minimal sneakers under soft studio lighting. |
| **On-Model Garment Overlays** | 8 | Transparent `WebP`/`PNG`, exact `1200×1600` match | Pre-aligned pixel-for-pixel to the base model's shoulders, neck, sleeves, and hem. *(Alternative: 8 aligned full-model frames crossfading the torso region.)* |
| **Atelier Hero Photo** | 1 | Landscape `WebP` (`2400×1400`) + optional portrait mobile crop | Warm daylight with strong visual interest centered inside the focal mask letter (`A`). |
| **Editorial Card Portraits** | 4–6 | Portrait `WebP`, `900×1200` (`3:4`) | Consistent warm-neutral color grading. Achieve staggered heights via layout styling, not distorted cropping. |
| **Footer Wordmark Fill Texture** | 1 | Low-key landscape `WebP` (`1800×500`) | Dark warm wood/studio shadows clipped inside the monumental footer wordmark. |

**Asset Loading Performance:** Preload `frontCutout` images for `#01–#03` immediately, and lazy-prefetch adjacent `backCutout` and `onModelOverlay` assets on idle or hover to prevent blank frames during flips and swaps.

---

## 10. Technical Implementation Recommendations & Build Plan

### Core Architecture Decisions
1. **Stack:** `Next.js` (App Router) + `TypeScript` + `Tailwind CSS` + `GSAP` (`ScrollTrigger`, `Flip`, `@gsap/react`). Keep slot-math helpers (`getRailSlotStyle(offset)`) framework-agnostic so they remain portable to Plain HTML.
2. **2.5D Perspective Rail (No WebGL Needed):** CSS transforms + GSAP deliver crisp photographic resolution, low bundle overhead, full DOM accessibility, and smooth 60fps transitions:
   - Slope the rail rod `~5°–8°` downward left-to-right.
   - Map `offset = index - activeIndex`:
     - `offset < 0` (exited): `x: -60%`, `y: -8%`, `scale: 1.08`, `opacity: 0`, `zIndex: 40`
     - `offset === 0` (active hero): `x: 0`, `y: 0`, `scale: 1`, `opacity: 1`, `zIndex: 30`
     - `offset > 0` (queue receding right): progressive step along the rod vector (`x: +offset * stepX`, `y: +offset * stepY`, `scale: Math.pow(0.84, offset)`, `opacity: Math.max(0.55, 1 - offset * 0.08)`, `zIndex: 30 - offset`).
3. **Wordmark Mask Zoom:** Use an inline `<svg viewBox="0 0 1440 900">` with `<clipPath>` applied to the atelier `<image>`. Animate GPU **`scale`** with `transformOrigin` pinned to the focal letter (`~38% 52%` for `A` in `HALE`). Never animate `font-size`. Convert final brand wordmark glyphs to `<path>` outlines for cross-browser rendering consistency.
4. **3D Garment Turn:** Use `perspective: 1200px` with two stacked `backface-visibility: hidden` faces (`0°` front, `180°` back). Pair button toggles with optional horizontal drag scrubbing mapping `dx` → `rotateY`.
5. **Accessibility & Reduced Motion:** Wrap GSAP setups in `gsap.matchMedia()` for responsive breakpoints and `prefers-reduced-motion: reduce`. Add semantic `<button>` / `<section aria-label>`, `aria-live="polite"` garment announcements, and full keyboard controls (`ArrowLeft`/`ArrowRight`, `Enter`, `Escape`).

### Recommended Build Order for Claude Code
1. **Scaffold & Tokens:** Set up Next.js App Router, Tailwind theme variables, variable fonts (`next/font/google`), and `src/data/{brand.config.ts,catalog.ts,lookbook.ts}` with clean placeholder silhouettes.
2. **UI Primitives & Shell:** Build `SplitSerifTitle`, `MonoLabel`, `PillButton`, `Header`, `Footer`, and `NewsletterBand`.
3. **Hero Angled Rack:** Implement `PerspectiveRail`, `HangingGarment`, `GarmentInfoPanel`, and `RailControls` with drag/arrow/wheel controls and the initial entrance timeline.
4. **Detail Overlay & 3D Flip:** Wire GSAP `Flip` lift-off/return, `GarmentTurner3D`, `SizeSelector`, `SpecTable`, and `SizeGuide` modal.
5. **Cart State & Drawers:** Add `useStorefront` (or Zustand) state for `Add to bag`, dynamic `Bag` count badge, `CartDrawer`, and `MobileMenu`.
6. **Editorial Scroll Sections:** Build `LookbookSwapper`, `WordmarkMaskZoom`, `EditorialGallery`, and `FlatSummaryRack`.
7. **Polish & QA Pass:** Fine-tune hanger hook offsets, tune touch-scroll ergonomics on mobile, verify Safari SVG `clipPath` and `backface-visibility` behavior, and test `prefers-reduced-motion` fallbacks.