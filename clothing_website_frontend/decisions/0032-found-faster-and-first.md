# 0032: Found, faster, and quiet in development

- Status: Accepted. Extends [0025](0025-working-on-the-real-backend.md) (search basics).
- Date: 2026-12-28
- Deciders: founder ("solve these issues firstly, make pages more optimized seo friendly"), engineering

## Context
Three things at once: React hydration errors on every page in development; titles such as "Visit" and one description shared by most
pages; and a home page whose main photo came late.

## Decision

### The hydration errors
The attributes React complained about (`bis_skin_checked`, `bis_register`, `__processed_…__`) are not ours. The browser extension
Urban VPN Proxy writes them into every page before React starts; `bis_register` carries its extension id.
- In development a small script in `<head>` wipes those marks as they appear (`src/lib/dev-clean.js`). A production build never sends it and never
  makes the report.
- `<body>` has `suppressHydrationWarning`. It covers that one element's attributes only, and ours has none, so it hides no mistake of ours.
- Not done: `suppressHydrationWarning` on every `<div>`. That would hide real mistakes too.

### Search and shared links
- Titles, descriptions and share cards are made from store data in one place (`src/lib/page-meta.js`); the owner's words come first.
- Structured data only says what the page itself shows: product, delivery fees and days, return window, breadcrumbs, list of pieces, shop.
- The sitemap carries each piece's photo and the tailor's page.
- `/bag` is no longer blocked in robots.txt: its page says `noindex`, which a blocked crawler never reads.

### Speed
- **The front garment is there from the first picture.** It used to fade in from nothing after its photo had arrived. Now it only settles by 3%, and its
  name and price don't fade either.
- **Photos are fetched at the size they are shown.** The front garment's `sizes` said 648 px where 585 px is drawn, which fetched the double-size file.
- **`/assets` is cached**: photos for a day (then refreshed in the background for 30), fonts for a year. Before, a returning visitor asked again for each file.
- The bag page is a full screen tall from the start, so its footer no longer jumps when the bag fills in.

### One page-wide name, one meaning
`@property` in CSS is page-wide, even in a CSS module. The shoe wheel registered `--x` and `--y` as numbers, which flattened every clothes rail; the table had
registered `--sx`, which the other home design uses for its garment shadows. Both use names of their own now, and `scripts/forbid.mjs` fails if a registered name is set by a file that doesn't use that stylesheet.

## Evidence
- **Hydration:** with the extension's marks copied by a script, four pages reported 0 errors; the same marks under a name we don't wipe gave 2 on each.
- **Home's first photo:** 1.1–1.2 s (three runs, slow 4G, processor slowed 4×); before, 1.7–2.6 s. **Bag's jump:** 0.144 → 0.
- **Still slow:** the empty bag's suggestions, 3.3 s. The bag isn't in search results.
- 516 unit tests and 200 browser tests pass (phone, desktop and phone without JavaScript); 9 tests pass on the real backend in the sandbox.
