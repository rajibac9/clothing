# 0021: The Studio — a normally scrolling storefront with 3D props between the sections; law 3 relaxed for it

- Status: Accepted (preview at `/studio`; becomes a store's home only when the founder approves)
- Date: 2026-12-22
- Deciders: founder ("i didnot like at all … we want a little fancy and many things in between that should be a 3d …
  lets re design from 0"; chose "3D shapes between sections", "Normal page scroll", "Relax law 3 a little", "you choose"),
  engineering

## Context
The founder rejected both earlier designs: B (the Shutter walk) as too plain, and A (the Gallery room walk) outright,
including its long pinned scroll and progress rail. They asked for a redesign from zero: a little fancy, many 3D things
in between, ordinary scrolling.

## Decision
- **Page:** ordinary scroll, no pinning, no scroll-jacking, no progress rail. Sections in order: hero (big serif brand
  name, NE name, lede, two pill CTAs, a tilting hero photo card), the edit (collections as glass tiles, one big and two
  small), on the rail (a native sideways scroller of stepped cards), spotlight (one piece with the full Dock), the shop
  in numbers, and visit (glass VisitCard).
- **3D (`src/scenes/studio/`, three.js 0.187.0, lazy chunk):** one transparent canvas fixed **behind** the page
  (`z-index: -1`, no pointer events), so it can never cover a photo or a control (laws 4, 5).
  - The camera follows the scroll; props are placed from DOM anchors (`data-prop`, `data-depth`, …) with real depth
    parallax.
  - Props, built from code (no models, nothing generated; law 7): four-hole buttons, a wound spool, a wire hanger,
    pins, a measuring tape, and silk with a moving sheen behind the hero card.
  - A needle pulls a black thread down the page as you scroll. The thread runs in the side margins and crosses only in
    the gaps between sections, tying a loop (`data-stitch`).
  - Props drift, follow the pointer and turn with scroll.
  - Lighting: one key from the left, a rim light, and a RoomEnvironment for metal reflections.
- **Law 3 relaxed for the Studio only:** soft gradients (page backdrop), glass panels (`backdrop-filter`), soft shadows
  and rounded corners. The forbid gate exempts `src/sections/studio/` for exactly those four rules.
  - Law 2 still holds: colours come from the four tokens and `color-mix()` only.
  - Law 4 still holds: no filters or blend modes on photos, and captions sit under photos, never on them.
- **Type:** Instrument Serif (display, with italic) and Manrope (text), both SIL OFL. They are self-hosted by
  `next/font`, which is part of `next`, so no new package. Devanagari uses the system Noto faces.
- **Motion:** sections rise in once (IntersectionObserver), the brand name rises word by word, and cards tilt toward
  the pointer (fine pointers only). Reduced motion: no reveals, no tilt, no idle 3D animation; the scene redraws only on
  scroll.
- **Fallbacks (law 8):** the page is server-rendered and complete. No JS, no WebGL, Save-Data, 2G, or a failed chunk
  leave the 3D out and nothing else changes.

## Consequences
- The founder can judge the Studio at `/studio` on both fixture stores. To make it a home: add `"c-studio"` to
  `STORIES` and route home on it (ADR 0020 makes the story store data), plus a T0 still for law 1 on home.
- Product rules written for the walks no longer apply here: "one piece per viewport" and the 546 px station rule.
  The spotlight still keeps price, sizes, Add to Bag, WhatsApp and the COD note together.
- Two older designs (B, A) stay in the code until the founder decides what to remove.

## Evidence / verification
- E2E `tests/e2e/studio.spec.js`: no-JS completeness; canvas behind the page with no pointer events; spotlight dock
  usable; axe clean.
- Screens: `reports/visual/studio/` (desktop 1440×900, phone 390×780, every ~0.9 screen).
