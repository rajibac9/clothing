# Design System

The working reference for how the storefront looks, moves and reads.
Longer rationale lives in `../FASHION_SPACE_SPEC.md` §6, §11, §12, §14; this
file is what you keep open while building. Where this file and the master
prompt differ from the spec, this file reflects the master prompt (it ranks
higher, see [WORKFLOW.md](WORKFLOW.md#authority-order)).

---

## 1. Colour: four tokens, nothing else

Every world sets exactly four colours. All other tones are derived.

```css
/* injected per request by the root layout from the world config — never hard-coded */
:root {
  --ground: #e9e5dd;   /* page and room colour */
  --ink:    #0c0c0c;   /* text, rules, primary buttons */
  --stone:  #85807a;   /* non-essential labels only (never prices, sizes, stock) */
  --earth:  #5c4c3b;   /* one material accent, used rarely */

  /* derived — the only other colours that may exist */
  --hairline:        color-mix(in srgb, var(--ink) 12%, transparent);
  --hairline-strong: color-mix(in srgb, var(--ink) 28%, transparent);
  --ink-soft:        color-mix(in srgb, var(--ink) 68%, var(--ground));
  --ink-faint:       color-mix(in srgb, var(--ink) 42%, var(--ground));
  --veil:            color-mix(in srgb, var(--ground) 92%, transparent); /* flat, never blurred */
}
```

Rules:

| Rule | Enforced by |
|---|---|
| Exactly four tokens: `ground`, `ink`, `stone`, `earth` (all required, `#rrggbb`). | `validateWorld()` |
| Ink on ground ≥ 7:1. Never below 4.5:1 anywhere. | `scripts/check-contrast.mjs` |
| Stone on ground ≥ 3:1 and used for decoration-level labels only. | contrast script + review |
| No gradients, glow, neon, glass blur, champagne gold, text-shadow. | `scripts/forbid.mjs` |
| Hover/active changes ink weight, opacity or an underline. Never hue. | review |
| Garment photos are never tinted, filtered, vignetted or overlaid. | `forbid.mjs` (no `filter`/`mix-blend-mode` on product images) + review |
| Colour swatches show the garment's real dye hex from product data. That is product data, not UI colour. | n/a |

The only box-shadow allowed is a single `--contact-shadow` token for floating
layers (drawer, menu). No `backdrop-filter` anywhere: the master prompt
supersedes the spec's nav-veil exception. Menus and drawers use `--veil`.

## 2. Type

Four voices, at most three per page.

| Voice | Job | Where |
|---|---|---|
| Display (serif or condensed, per archetype) | One idea per screen | Cover title, room titles |
| Text (grotesk / humanist) | Everything functional | Body, product names, buttons |
| Mono | Index and facts | `03/12`, SKU, `NPR 4,850`, `INCL. VAT`, room numbers |
| Devanagari pair | Nepali copy | Matched x-height to the Latin text face |

- Oversized display with tight leading (`--lh-tight: 0.92`), at most two display moments per viewport.
- Prices, sizes, counts: tabular lining numerals (`font-variant-numeric: tabular-nums lining-nums`).
- Mono micro-labels: 11–12px, ≥ 7:1 contrast, uppercase allowed for Latin only.
- **Devanagari**: `letter-spacing: 0`, never `text-transform: uppercase`, never italic, body line-height ≥ 1.7, headings ≥ 1.2. Use `:lang(ne)` selectors so this is automatic.
- Streetwear worlds may set display copy lowercase. Formal worlds use sentence case.
- Fonts: self-hosted WOFF2, subset (Latin + Devanagari), metric-matched fallback to kill CLS, preload only the one face above the fold, ≤ 60 KB of fonts above the fold. Licence proof in `research/fonts/<family>.md` before use.

Fluid scale (from spec §6.4.1):

```css
--fs-micro: clamp(0.6875rem, 0.66rem + 0.1vw, 0.75rem);
--fs-small: clamp(0.8125rem, 0.78rem + 0.15vw, 0.9rem);
--fs-body:  clamp(0.9375rem, 0.9rem + 0.2vw, 1.0625rem);
--fs-lede:  clamp(1.125rem, 1rem + 0.6vw, 1.5rem);
--fs-title: clamp(1.75rem, 1.2rem + 2.4vw, 3.25rem);
--fs-cover: clamp(3rem, 1rem + 9vw, 11rem);   /* once per page */
```

## 3. Grid and the layout vocabulary

A 12-column fluid grid (`.frame`), gutter `clamp(1rem, 3.2vw, 3.75rem)`.
Layouts are chosen from a fixed vocabulary. There is no product-card grid.

| Recipe | Desktop | Phone (designed, not collapsed) | Use |
|---|---|---|---|
| `rail` | Full-bleed horizontal rail, one piece per viewport width, scroll-snapped | Full-bleed vertical sequence, one piece per screen | Collection walk |
| `offset-5-7` | Image cols 1–5, text 7–12 (or mirrored) | Image full width, text below on the hard cut | Look + note |
| `offset-3-9` | Index/label in 1–3, garment 4–12 | Label above, garment full width | Hero piece, detail study |
| `cut` | Full-viewport hard cut between pieces, no transition | Same | Between pieces |
| `detail-strip` | 3–4 detail stills (hem, stitch, label, fabric macro) at equal height, each captioned in mono | Horizontal swipe strip, each ≥ 60vw | Plinth, below the buy screen |
| `index` | Numbered list, mono index + name + price | Same | Archive, search results |

Rules:

- **One piece per viewport.** Never two garments competing on one phone screen.
- Rhythm across a page alternates ratios (5/7 then 7/5 then 3/9), never repeats the same recipe three times in a row.
- 1px hairlines divide space. Frames are thin rectangles. Radius is `0` (or `2px` max).
- Detail stills are first-class: they get their own `detail-strip`, captions, and alt text.

## 4. The 390 × 780 Plinth budget (the "massive product" contract)

On a 390×780 phone, the product screen must show the garment at ≥ 70% of the
viewport height **and** the buy controls, with no scrolling. That is a
fixed-pixel budget, so we design it as one:

```
y=0    ┌──────────────────────────────┐
       │ bar: mark · Menu · Bag (2)   │  44px  (sits on ground, never on the garment)
y=44   ├──────────────────────────────┤
       │                              │
       │        GARMENT (cut-out)     │  ≥ 546px  (70% of 780)
       │  real photo, real colour,    │
       │  shadow falls right          │
       │                              │
y=590  ├──────────────────────────────┤
       │ NPR 4,850  INCL. VAT · COD ✓ │  24px  mono, stock line folds in here
       │ ○ ○ ○  colour (if > 1)       │  44px  (row omitted for single colour)
       │ S  M  L  XL                  │  44px
       │ [Add to Bag] [Buy now] [💬]  │  44px  (💬 = WhatsApp, ADR 0035)
y=780  └──────────────────────────────┘
```

- Single-colour pieces get the colour row back as breathing room.
- The COD note and VAT label live in the price row, so all four commerce
  facts (price, size, Add to Bag, WhatsApp) plus COD are on screen.
- Fabric, fit, size chart, detail stills, legal and delivery copy follow
  below on hard cuts.
- **This is a test, not a guideline.** A Playwright spec at 390×780 asserts
  the garment image's rendered height ≥ 546px and that price, Add to Bag,
  WhatsApp and the COD note are fully inside the viewport. See
  [WORKFLOW.md](WORKFLOW.md#automated-gates).

**Amendments from the V0 review** (`story/scenarios/CROSS_REVIEW.md`):

- **Image box is 554 px (y 44–598), hook included, and the hook never sits under the bar.**
  The extra 8 px comes from the dock pad (dock = 182 px). Publish rejects hooks taller than 12% of the image.
- **The garment is a DOM `<img>` on every tier** (ADR 0007). The test measures that element.
- **Wide garments,** with r = w/h:
  - r ≤ 0.714: no crop.
  - 0.714 < r ≤ 0.80: height-bound, bleed ≤ 6% per side; the uncropped image shows on `/piece`.
  - r > 0.80: needs a hung "station pose" (sleeves down, lehenga from the waistband), or the piece is left off stations.
  - Width-bound exceptions need an ADR.
  - The Gallery applies the same rule to its phone prints (`phonePrint` in `src/scenes/gallery/path.js`; its print
    keeps a 3% margin up to 0.67, then crops; [ADR 0020](../decisions/0020-home-story-per-store.md)).
- **Light side:** the shoot guide asks for the window on the garment's **left**. A wrong side warns; it never blocks. **Never mirror a garment photo** (it flips plackets, pallu, ties, logos, text).
- **Facts by the price come from data:** COD coverage, delivery fee and ETA, and order channel (WhatsApp/Viber) are owner data, never fixed copy.
- **Digits:** Latin digits for price, size and stock in both languages.

If a beautiful transition and a larger garment conflict, the garment wins.

## 5. Motion

| Token | Duration | For |
|---|---|---|
| `--t-micro` | 140ms | Underline draw, focus tick, toggle |
| `--t-ui` | 280ms | Drawer, menu, quick look |
| `--t-scene` | 900ms | Camera holds, room-level changes |
| `--t-threshold` | 1600ms | Door-to-door travel (T1/T2 only) |

- Slow dollies and hard cuts. The camera moves; objects rest.
- One primary motion per moment. If the camera moves, text does not.
- No bounce, no confetti, no marquee, no `animate-*` utilities, no infinite DOM animation without a reduced-motion override.
- On the Rack nothing moves by itself: the shopper scrolls, drags or points, and the cloth answers. Values: [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md) ([ADR 0026](../decisions/0026-you-move-the-clothes-answer.md)).
- `prefers-reduced-motion`: thresholds become a 200ms opacity cross-fade; camera jumps to the nearest hold; scrubbing still works but without inertia.

## 6. Light (the one rule that ties photos to rooms)

One raking key light from the **left** in every room; long soft shadow to the
**right**. Every composited garment casts a shadow that agrees with it:
the shadow plane is generated from the cut-out alpha, offset right and down,
softened, and drawn on the floor of the room, never on the garment itself.
On the Rack a garment also shades the wall and the one hanging behind it, never the one in front, which is for sale
([ADR 0024](../decisions/0024-real-clothes-on-the-rack.md)). Its wall also carries window light, from the left, by the
shop's clock. It is on the wall behind the clothes, never on a garment ([ADR 0026](../decisions/0026-you-move-the-clothes-answer.md)).

## 7. Interaction details

- Focus: `outline: 1px solid var(--ink); outline-offset: 3px;` on every focusable element. Never removed.
- Targets ≥ 44×44 CSS px, including size pills and swatches.
- Active: 1px `translateY`, no scale.
- Disabled: `--ink-faint` plus a written reason ("Choose a size").
- Sold-out size: hairline strike through the pill plus visible text, not colour alone.
- `::selection { background: var(--ink); color: var(--ground); }`

## 8. Copy

Copy is part of the design. EN and NE, short, plain, specific.

- Write like a person at the counter: "The M is gone. The L runs a thumb larger; we'd take it."
- Banned (CI-enforced, case-insensitive, EN and NE equivalents): *discover, elevate, curated for you, unlock, premium experience, unleash, seamlessly, step into, timeless elegance, hurry, limited time only, inbox for price, buy this look* — full list in `scripts/banned-copy.json`.
- Every line is either specific (a place, a fabric, a fact) or useful (a size tip, an hour).
- Prices are always visible, always NPR, always tax-inclusive with `INCL. VAT`.

## 9. Archetypes (worlds must differ structurally)

Two stores of different archetypes must differ in at least five structural
ways (spec §12.6): room set, home section order, threshold type, type
pairing, layout recipe mix, camera rail, light quality, nav placement of the
Plan, footer composition. Starting archetypes: Formalwear "Dark Gallery",
Streetwear "Concrete Room", Women's contemporary "Bone Atelier",
Traditional "Textile Hall" (spec §12.1–12.4).
