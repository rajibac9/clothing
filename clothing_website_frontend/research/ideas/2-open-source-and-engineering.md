# Open-source projects, libraries and engineering techniques

Checked 2026-12-28. Stars, licence and last push are from the GitHub API; versions and release dates from the npm registry; sizes are min+gzip from bundlejs for the **whole** package (tree-shaking can make them smaller). Bundlephobia sat behind a bot check, so it was not used. "Measured here" means a read-only test run in this project; nothing was saved or installed. Docs marked "bundled" are the copy inside `node_modules/next/dist/docs` for the exact Next version in use.

**One conclusion runs through all of this: no new runtime package is needed.** The home page has about 3 KB left of its 150 KB, and each useful package either does not fit or can be replaced by a small file of our own.

## Which storefront solutions are worth copying?

### Takeaway
Copy patterns, not code. The two best-known starters are archived. The useful ideas are filters kept in the URL, facts streamed into a static shell, and an order link that works for guests.

### Cited Findings

| Project | Licence | Stars / last push | Take | Effort | Verdict |
|---|---|---|---|---|---|
| [vercel/commerce](https://github.com/vercel/commerce) | MIT | 14,299 / 2026-10-19, **archived** | Nothing; its README sends readers to vercel/shop | - | Skip |
| [vercel/shop](https://github.com/vercel/shop) | MIT | 174 / 2026-12-10 | Idea: Markdown versions of pages plus `/llms.txt`; optimistic cart | S | Adapt, low priority |
| [Shopify/hydrogen](https://github.com/Shopify/hydrogen) | MIT | 2,200 / 2026-12-24 | Reference only; tied to Shopify's API | - | Skip as code |
| [medusajs/nextjs-starter-medusa](https://github.com/medusajs/nextjs-starter-medusa) | MIT | 2,783 / 2026-04-23, **archived, deprecated** | Nothing; replaced by dtc-starter | - | Skip |
| [medusajs/dtc-starter](https://github.com/medusajs/dtc-starter) | MIT | 202 / 2026-12-28 | Reference for accounts, order history and promo codes, once the backend has them | L | Later |
| [saleor/storefront](https://github.com/saleor/storefront) | **FSL-1.1-ALv2**, not open source until it converts to Apache 2.0 after two years | 1,663 / 2026-12-18 | Ideas only: guest order page behind an HMAC-keyed URL; checkout step in the URL; cached catalogue with live cart | M | Adapt the idea, do not copy code |
| [yournextstore](https://github.com/yournextstore/yournextstore) | MIT | 5,564 / 2026-12-26 | Nothing; needs a key for its hosted platform | - | Skip |
| [nuqs](https://github.com/47ng/nuqs) 2.10.3 (2026-11-10) | MIT | 10,937 / 2026-12-23 | Its rules, not the package: replace history, do not scroll, drop default values from the URL ([options](https://nuqs.dev/docs/options)) | S | Adapt; 9.98 KB does not fit the home page |

- Saleor caches browsing data, keeps the cart live, and has webhooks call `revalidateTag`, with time limits as a fallback — [Saleor README](https://github.com/saleor/storefront). This site already has the same thing (`src/lib/revalidate.js`, signed), so there is nothing to add.

### Inferences
- **Filters and sort (M, about 0 to 1 KB):** use a plain `<form method="get">` or links such as `?size=m&colour=indigo&sort=price`, read on the server. It works without JavaScript, can be shared on WhatsApp, and Back works. A small script can then submit on change. This beats nuqs, which is built for client state.
- **Guest order page (M, needs backend):** a signed link sent on WhatsApp showing order status, with no account. This is the best idea found in the Saleor code base.

### Gaps
- Vendure's starter returned no result under the repo name tried; not evaluated.
- Hydrogen's filter documentation returned 404, so its filter design is not described here.
- None of the pages read described a filter interface in useful detail.

## Which small search suits 50 to 500 products, with typos and Nepali text?

### Takeaway
Write our own: about 1 KB of code handled typos and Devanagari in a test here. If a package is ever wanted, MiniSearch is the one. Two popular choices break Nepali words apart.

### Cited Findings

| Option | Licence | Stars | Latest release | Size | Devanagari | Verdict |
|---|---|---|---|---|---|---|
| **Own file** | ours | - | - | **0.6 KB** (prototype) | Correct in test | **Adopt** |
| [MiniSearch](https://github.com/lucaong/minisearch) 7.3.0 | MIT | 6,257 | 2026-12-22 | 6.09 KB | Correct: splits on spaces and punctuation only | Fallback |
| [uFuzzy](https://github.com/leeoniya/uFuzzy) 1.0.19 | MIT | 3,050 | 2025-08-22 | 4.28 KB | **Breaks** with its documented Unicode splitter | Skip |
| [Fuse.js](https://github.com/krisk/Fuse) 7.5.0 | Apache-2.0 | 20,568 | 2026-07-13 | 9.63 KB | README says its token search is Unicode-aware; not tested | Skip: size |
| [Orama](https://github.com/oramasearch/orama) 3.1.18 | Apache-2.0 on npm; GitHub cannot classify the repo licence | 10,639 | 2025-12-19 | 25.3 KB | **Breaks**: its own "nepali" splitter drops vowel signs | Skip |
| [FlexSearch](https://github.com/nextapps-de/flexsearch) 0.8.212 | Apache-2.0 | 13,827 | 2025-09-06 | 4.5 to 16.3 KB by build ([README](https://github.com/nextapps-de/flexsearch)) | README lists Hindi; not tested | Skip |
| [Pagefind](https://github.com/Pagefind/pagefind) | MIT | 5,650 | push 2026-12-23 | not checked | not checked | Skip: indexes built HTML, while stock and pieces change daily |

- Measured here, on `नेपाली ढाका टोपी`: MiniSearch's splitting rule gives the three words. Orama's [Nepali rule](https://github.com/oramasearch/orama/blob/main/packages/orama/src/components/tokenizer/languages.ts) `/[^a-z0-9अ-ह]+/` gives single consonants (न, प, ल, ढ, क, ट, प). uFuzzy's [documented Unicode splitter](https://github.com/leeoniya/uFuzzy) `[^\p{L}\d']+` does the same.
- The splitting rules were run on their own; the libraries were not executed.
- Measured here, own prototype: 993 bytes, 598 gzipped; about 3 ms per search over 500 pieces on this PC. It found `jaket` and `jakcet` (jacket), `pasmina` (pashmina), `कूर्ता` (कुर्ता), `टोपि` (टोपी) and `red topi`, and returned nothing for `shirt`, which was correct for the four sample pieces.
- PostgreSQL ships Hindi and Nepali word stemmers — [PostgreSQL docs](https://www.postgresql.org/docs/current/textsearch-dictionaries.html). Its `pg_trgm` extension is trusted, so it can be installed without superuser rights, and it supports fast similarity search — [pg_trgm docs](https://www.postgresql.org/docs/current/pgtrgm.html).

### Inferences
- **How it fits (M):** a `/search?q=` page that searches on the server using the catalogue already cached there, so it works without JavaScript. The same file can load on focus of the search box for instant results. It sends no search engine to the phone and needs no backend change.
- Spelling matching does not link `kurta` to `कुर्ता`. That needs both names per piece plus a small alias list (kurta/kurtha, topi/टोपी), **kept as data**. This list matters more than the choice of library.
- Moving to Postgres search makes sense above roughly 2,000 pieces, or when the ERP itself wants search (a judgement, not a measurement).

### Gaps
- Phone speed was not measured. A cheap Android will be several times slower than this PC.
- `pg_trgm` ignores "non-word" characters, and whether Devanagari vowel signs count as word characters depends on the database locale. Ask the backend team to run `select show_trgm('कुर्ता')` before relying on it.

## Interaction and 3D: is anything better than what exists?

### Takeaway
No. The existing cloth rail is lighter and more specific than anything found. The one realistic addition is a drag-to-turn view from a short phone video, using ordinary images and our own small script.

### Cited Findings

| Project | Licence | Maintenance | Size | Verdict |
|---|---|---|---|---|
| [model-viewer](https://github.com/google/model-viewer) 4.4.0 | Apache-2.0 | 8,485 stars, release 2026-10-09 | **297 KB** | Skip: twice the whole page budget, and shops have no 3D models |
| [OGL](https://github.com/oframe/ogl) 1.0.11 | Unlicense | 4,805 stars, release 2025-01-27, last push 2025-04 | 39.2 KB whole | Skip: the rail's own WebGL2 code already does this job |
| [Embla](https://github.com/davidjerleke/embla-carousel) 8.6.0 | MIT | 8,718 stars, release 2025-04-04, active pushes | 7.62 KB | Skip: CSS scroll-snap does this at 0 KB |
| [use-gesture](https://github.com/pmndrs/use-gesture) 10.3.1 | MIT | 9,637 stars, **no push since 2024-07** | 12.1 KB | Skip: stale, and pointer events are already handled |
| [Spark](https://github.com/sparkjsdev/spark) 2.5.0 (Gaussian splats) | MIT | 4,224 stars, release 2026-12-25 | could not be measured | Skip for now |
| [GaussianSplats3D](https://github.com/mkkellogg/GaussianSplats3D) | MIT | 3,009 stars, last push 2025-10 | not checked | Skip |
| [js-cloudimage-360-view](https://www.npmjs.com/package/js-cloudimage-360-view) 4.9.5 | MIT | release 2026-03-22 | 1.4 MB unpacked; gzip not measured | Adapt the idea |

- Codrops has cloth demos, but most of the newer ones use WebGPU rather than WebGL — [cloth tag](https://tympanus.net/codrops/hub/tag/cloth/). [Exporting a cloth simulation from Blender](https://tympanus.net/codrops/2025/08/20/exporting-a-cloth-simulation-from-blender-to-an-interactive-three-js-scene/) plays a pre-baked movement with code supplied, a cheap way to add one authored motion. References only. (From a search summary; pages not opened.)
- Splat file sizes: one small object was 3.6 MB as SPZ, and one guide advises staying under 15 MB on mobile. These come from vendor blogs and were seen only in a search summary: [ar-go](https://ar-go.co/blog/gaussian-splatting-deliverables/), [Polyvia3d](https://www.polyvia3d.com/guides/gaussian-splatting-mobile-capture).

### Inferences
- **"Turn it around" (M, about 1 to 2 KB, lazy):** hang the piece, record a slow turn, take 16 to 24 frames, cut them out with the existing script, drag sideways to turn. At the 8 to 17 KB per 400 to 600 px frame measured below, 24 frames cost roughly 200 to 400 KB, so load them only when the shopper asks. Without JavaScript it falls back to front and back photos. All frames are real photos, so it respects the photo rule.
- Splats fail on three counts: several megabytes on 4G, unknown speed on cheap phones, and soft results that would misstate the fabric.

### Gaps
- No test of splats on fabric or on low-end Android was found.
- Source availability and licences of individual Codrops demos were not checked. Check each before copying a line.

## Performance and engineering: what is worth doing?

### Takeaway
Three small steps give the most: AVIF for photos, real-shopper speed reporting to our own endpoint, and screenshot tests with the Playwright already installed. All three need no new package.

### Cited Findings

| Item | Cost to page | Effort | Verdict |
|---|---|---|---|
| **AVIF photos** | 0 KB | S for uploads, M for baked assets | **Adopt** |
| **Web vitals from real phones**, using Next's `useReportWebVitals` | about 3.5 KB of measuring code | S to M | **Adopt, lazily** |
| **Playwright screenshots** (`toHaveScreenshot`) | 0 | S to M | **Adopt**; not used today |
| `experimental.useOffline` | not measured | S | Trial only: experimental |
| Web app manifest (installable) | 0 | S | Adopt |
| [Serwist](https://github.com/serwist/serwist) 9.6.0, MIT, 1,516 stars, `@serwist/next` has 10 dependencies | service worker | M | Skip; a short hand-written worker is enough if offline is wanted |
| Speculation Rules | 0 KB | S | Trial for plain links only |
| [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci) 0.18.0, Apache-2.0, release 2026-12-17, 11 dependencies | 0 | M | Skip for now: a budget gate and timing script exist |
| `reactCompiler` | not measured | S | Skip: needs a new Babel package |
| `experimental.inlineCss` | HTML grows | S | Trial and measure; bundled docs say skip it where returning visitors are common |
| [Umami](https://github.com/umami-software/umami), MIT, 41,094 stars | 4.3 KB script | M | Best choice if a dashboard is wanted; needs Node and Postgres 12.14+ |
| [Plausible](https://github.com/plausible/analytics), AGPL-3.0, 30,249 stars | not measured | L | Skip: heavier licence, no gain over Umami |
| [GlitchTip](https://gitlab.com/glitchtip/glitchtip-backend), [MIT](https://gitlab.com/glitchtip/glitchtip-backend/-/raw/master/LICENSE) | client script not measured | M | Later; start by posting errors to our own endpoint |
| [imgproxy](https://github.com/imgproxy/imgproxy), Apache-2.0, 11,271 stars | 0 | M | Skip: Next already resizes with sharp |

- **AVIF, measured here** on 9 of the project's own cut-out photos at 600 px, in opaque areas only: WebP at quality 75 averaged 22.9 KB (PSNR 35.8 dB); AVIF at quality 50 averaged 14.0 KB (35.4 dB) and at 55 averaged 16.4 KB (36.2 dB). So at about equal quality it is **roughly 30 to 35% smaller**, with similar encoding time (about 43 ms). The sources were already WebP, and PSNR is a crude measure, so judge a few fabrics by eye.
- Next's own guidance is more cautious: about 20% smaller, 50% longer to encode, each format stored separately, "we still recommend using WebP for most use cases", and any proxy must forward the `Accept` header — [bundled image docs](https://nextjs.org/docs/app/api-reference/components/image).
- `useReportWebVitals` reports LCP, CLS, INP, FCP and TTFB to any address — [bundled docs](https://nextjs.org/docs/app/api-reference/functions/use-report-web-vitals). The standalone [web-vitals](https://github.com/GoogleChrome/web-vitals) 6.2.3 (Apache-2.0, 2026-10-05) is 3.31 KB; the copy inside Next is about 3.5 KB. Nothing in `src/` uses either today.
- `useOffline` keeps a failed page change waiting and retries when the connection returns. It does not help a full reload while offline — [bundled docs](https://nextjs.org/docs/app/guides/offline-support).
- Speculation Rules: Chrome and Edge 121+, Safari 27.3; Chrome ignores them under Save-Data, low battery or low memory; on mobile, moderate mode allows 2 prerenders — [Chrome docs](https://developer.chrome.com/docs/web-platform/prerender-pages).

### Inferences
- **AVIF steps:** for `/media/` uploads, change one line to `formats: ["image/avif", "image/webp"]`. Files in `/assets/` bypass the resizer (`src/ui/img.js`), so they need AVIF copies and a format choice. The rail loads photos with `new Image()`, so measure decoding time on a cheap phone before switching its textures.
- **Vitals:** the home page has about 3.2 KB left, so load the reporter after the page is idle, or a direct `PerformanceObserver` of our own for LCP, CLS and INP. Send no personal data. Speed today is only known from simulation, so this is how to learn the truth.
- **Speculation Rules** add little here, because Next links already prefetch and change pages without a full load.
- **Lighthouse CI** becomes worthwhile once there is a CI server.
- **Backend requests, in order:** a read-only public catalogue endpoint with `ETag`/`Cache-Control`; Django's database or file cache is enough without Redis; `pg_trgm` only if the ERP wants search.

### Gaps
- `next build` size changes for `useOffline`, `inlineCss` and vitals were not measured, since that would mean editing the project.
- Umami's 4.3 KB is its cloud script; the self-hosted one should be similar but was not checked.
- Next turns quality 75 into AVIF quality 47 (`node_modules/next/dist/server/image-optimizer/sharp.js`). That is just below the lowest setting tested here (50), so production files should be slightly smaller, and very slightly softer, than the 14.0 KB figure.
- Bundle analysis tools were not compared; `scripts/budget.mjs` already guards the total.
- The Speculation Rules page was read only in part; its CSP rules were not seen.

## Which background-removal models may a shop use commercially?

### Takeaway
Stay on the present model or trial BiRefNet. **Never run rembg without naming a model:** its default is now BRIA RMBG-2.0, which needs a paid agreement for commercial use.

### Cited Findings

| Model | Licence | Notes | Verdict |
|---|---|---|---|
| isnet-general-use (in use, `scripts/photos/own.py` line 175) | Repo [Apache-2.0](https://github.com/xuebinqin/DIS), last push 2024-09 | Named explicitly, so the project is not affected by the new default | Keep |
| [BiRefNet](https://huggingface.co/ZhengPeng7/BiRefNet) general, lite, HR | **MIT**, card updated 2026-12-19; repo 4,574 stars | Already supported by rembg as `birefnet-general` and `birefnet-general-lite` | **Adopt after a trial** |
| [BEN3](https://huggingface.co/PramaLLC/BEN3) | MIT, but includes DINOv3 weights under Meta's own licence | About 434 MB; rembg calls it faster and lighter than birefnet-general | Second choice |
| [BRIA RMBG-2.0](https://huggingface.co/briaai/RMBG-2.0) | Card links **CC BY-NC**; paid agreement for commercial use | About 1.02 GB; **rembg's default** ([README](https://github.com/danielgatis/rembg)) | **Skip** |
| [SAM 2](https://github.com/facebookresearch/sam2) | Apache-2.0, 20,436 stars | Click-to-select, not one-step cut-out | Skip; only for repairs by hand |
| [SAM 3](https://github.com/facebookresearch/sam3) | [Custom SAM License](https://github.com/facebookresearch/sam3/blob/main/LICENSE): use allowed, with trade-control and military limits | 12,628 stars | Skip: heavier terms, no need |

- rembg itself is MIT, version 2.0.98 (2026-12-24), 26,440 stars. Its README states that model weights carry their own licences — [rembg](https://github.com/danielgatis/rembg).
- rembg offers `-dc` to remove background colour from edges, and advises it first for the newer models — [rembg README](https://github.com/danielgatis/rembg).

### Inferences
- **Trial (S):** run `birefnet-general` beside the present model on about 20 difficult photos (white shirt on a white wall, lace, fringe, straps) and compare the edges. This runs on the owner's computer and costs shoppers nothing.
- Add a one-line check that fails if a cut-out session is opened without a model name.
- Edge colour removal changes edge pixels of the photo. Check it against the "never altered" rule before use.

### Gaps
- No quality or speed comparison on garments was run, since it needs model downloads.
- The licences of the training data behind these models were not examined. This is not legal advice.
