# clothing_website_frontend

The public storefront for Nepali clothing brands: the "Fashion Space" in
the specs. Each brand gets a site that feels like walking through its own
building. It stays fast on a mid-range Android over 4G, and it sells a shirt
in under twelve seconds.

- **Engine is code. Stores are data.** A new brand launches by data and photos, never by a code change.
- **Backend:** `../clothing/backend` (Django). Catalogue, stock, prices, legal identity and branches come from there.
- **Owner tools:** `../clothing/clothing_admin_frontend`. The owner never opens this repo.

> Status: **M0 and M2 passed, M1 frontend done, M3 built (2026-12-20).** The home walk ("The Shutter") runs on placeholder plates: shutter rise, hard cuts, three stations, the roof, the loop, with and without JavaScript. Gate G1b waits on the device and shopper tests in [reports/visual/V1.md](reports/visual/V1.md). M4 prep is done (generation tool research, composite preview, inpaint registration); the generation tool is chosen: Google Gemini platform ([ADR 0015](decisions/0015-gemini-platform-for-generation.md)). Generation stays blocked until G1b passes and the Bible is approved ([ADR 0014](decisions/0014-m4-prep-before-g1b-evidence.md)). M5 prep is done too (plate export and QA, manifest-driven plates, BIBLE §7 loading order, [ADR 0016](decisions/0016-m5-prep-before-approved-masters.md)). Archetype profiles (BIBLE §10, rev 1.2, approved 2026-12-20) are built: streetwear and traditional stores now walk different structures (order, threshold, rail, light, footer, nav), so the Template Test passes, 8 of 9 ([reports/visual/template-test.md](reports/visual/template-test.md)). Backend needs are in [BACKEND_UPGRADE.md](BACKEND_UPGRADE.md); this repo never edits the backend.

## Read in this order

| Doc | What it answers |
|---|---|
| [CLAUDE.md](CLAUDE.md) | The law and the working rules, condensed (for engineers and coding agents) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the system fits together: layers, folders, request lifecycle, tiers, failure behaviour |
| [docs/BACKEND_INTEGRATION.md](docs/BACKEND_INTEGRATION.md) | What the backend really offers today, the driver seam, owner-data map, backend hand-off list |
| [CHANGES_FOR_BACKEND.md](CHANGES_FOR_BACKEND.md) | The front and back photo standard: what the backend must keep and add |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, type, layout vocabulary, the 390×780 Plinth contract, motion, copy |
| [docs/VISUAL_DIRECTION.md](docs/VISUAL_DIRECTION.md) | The Rack's visual direction: principles, every motion value, before/after, what to work on next |
| [docs/NEXT_LEVEL.md](docs/NEXT_LEVEL.md) | What to build next, in order: colour, size help, sharing, search; what was researched and left out |
| [docs/SEO.md](docs/SEO.md) | What search results and shared links show, and what to do before going public |
| [docs/PHOTO_GUIDE.md](docs/PHOTO_GUIDE.md) | How a store takes its own photos and gets them on the rail, the shoe wheel or the table, with one command |
| [docs/SCROLL_STORY.md](docs/SCROLL_STORY.md) | How the generated building is made, gated and budgeted |
| [docs/VISUAL_PHASE.md](docs/VISUAL_PHASE.md) | The two visual scenarios (A Gallery, B Shutter), the V0–V6 proof ladder, owner/shopper scorecards, the agents |
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | Authority order, phases and gates, task flow, dependency protocol, CI gates, DoD, PR checklist |
| [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md) | The build plan: milestones M0–M8, tasks, tests, exit gates |
| [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md) | What is blocked, what needs a decision, conflicts already resolved |
| [decisions/](decisions/) | ADRs |

Source documents (one level up, not copied here):
`../FASHION_SPACE_SPEC.md`, `../CLOTHING_BRAND_WEBSITE_BACKEND_MASTER_SPEC.md`,
`../nepal_apparel_os_100m_master_blueprint (1).md`. The master prompt is stored
verbatim in [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md).

## The design in one screen

```
LAYER 3  DOM commerce + type   prices, sizes, stock, Add to Bag, WhatsApp, legal. Complete without JS or WebGL.
LAYER 2  DOM overlays          door labels, hotspots (real buttons), Plan
LAYER 1  The building          T2/T1: generated rooms + real garments composited by code (one WebGL canvas)
                               T0: approved keyframe stills as CSS depth plates (≤ 450 KB, zero Three.js)

data:  pages → src/lib/api-server.js → driver: fixtures | erp (staff API, read-only) | storefront (real shops, with checkout)
```

## Quick start

Node ≥ 22.12.

```bash
cp .env.example .env.local     # BACKEND_MODE=fixtures works offline
npm ci
npm run dev                    # http://localhost:3000 renders DEV_HOST_OVERRIDE (closet-nepal.test)
npm run check                  # lint + typecheck + gates + unit tests
npm run build && npm run gate:budget   # transfer budgets on the production build
npm run build:e2e && npm run test:e2e   # Playwright on both builds (uses installed Chrome; ADR 0020)
npm run screens -- http://localhost:3130 --at=2026-12-20T15:15:00Z   # walk screenshots at 21:00 (server running)
npm run cutout:check -- <dir>  # publish check for garment cut-outs (hook, aspect, light side)
npm run composite:preview -- --cutout=<png>  # station composites + contact sheet → reports/composite/
npm run plates:make -- --dressing=concrete  # approved masters → AVIF/WebP plates + manifest (needs an APPROVALS row)
npm run plates:qa                            # BIBLE §5 caps on the shipped plates
```

To see the other fixture store, set `DEV_HOST_OVERRIDE=tana-bana.test`, or
send a `Host: tana-bana.test` header. Public static files go in
`public/assets/` only (ADR 0010).

The two fixture stores are **demo stores** (`demo: true`): their first collections use licensed sample photos of real
clothes from Pixabay (30 categories, [ADR 0018](decisions/0018-licensed-stock-samples-for-demo-stores.md)), credited
at `/credits`. Nothing is generated. To refresh them (needs `PIXABAY_API_KEY` in `.env.local`):

```bash
node --env-file=.env.local scripts/samples/pixabay.mjs <tmpDir>   # candidates per category (categories.json)
node scripts/samples/sheet.mjs <tmpDir>                           # contact sheets: look at every candidate
node scripts/samples/pick.mjs <tmpDir>/candidates.json picks.json # download + re-encode the reviewed picks
node scripts/samples/build-demo-catalogue.mjs                     # merge demo-pieces.json into the fixtures
```

**Scenario A, the Gallery** ([ADR 0019](decisions/0019-scenario-a-gallery-demo.md), [0020](decisions/0020-home-story-per-store.md)). A real-time three.js room
(lime plaster, Newari arched niches, Patan brick, one raking key light) that the camera walks on scroll. Each sample
photo stays a DOM `<img>` pinned onto its frame, and price, sizes, Add to Bag and WhatsApp are the usual dock. **The
home story is store data** (`world.story`: `"b-shutter"`, `"a-gallery"` or `"c-rack"`): Closet Nepal's home is the Rack, one rail per kind of garment, hung with real cut-out photos, a big wheel for shoes ([ADR 0031](decisions/0031-shoes-on-the-big-wheel.md)) and a turning table for bags ([ADR 0030](decisions/0030-what-cannot-hang-stands.md); [ADR 0024](decisions/0024-real-clothes-on-the-rack.md), [how to add photos](decisions/0024-real-clothes-on-the-rack.md#consequences)); the Gallery is at `/gallery`, Tana
Bana's is the Shutter, and Shutter stores keep the Gallery at `/gallery` for comparison. Without JS or WebGL the
Gallery is its T0 tier: baked stills of the same room behind each real photo, fully shoppable. Rebake after changing a
store's colours or adding a new photo shape (server running for that store):

```powershell
npm run gallery:bake -- http://localhost:3000
```

E2E needs two builds (`.next`, and `.next-shutter` with Closet Nepal pinned to the Shutter for B's specs):

```powershell
npm run build:e2e
```

```powershell
npm run test:e2e
```
 Two Closet Nepal bays play a 5 s on-model film on arrival (stock films, reviewed;
`scripts/samples/clip.mjs`). Code: `src/scenes/gallery/`, `src/sections/GalleryWalk.jsx`.

**On the real backend** ([ADR 0025](decisions/0025-working-on-the-real-backend.md)). This runs the Django backend against
a throwaway database and fills it with this shop. It needs PostgreSQL's programs and the backend's virtualenv, and changes neither.

```powershell
npm run sandbox
```

Then, in a second terminal, open http://localhost:3044 after:

```powershell
npm run dev:sandbox
```

`npm run test:sandbox` checks the driver against it.

Environment (server-only unless prefixed `NEXT_PUBLIC_`; there should be none of those for secrets):

| Var | Mode | Purpose |
|---|---|---|
| `BACKEND_MODE` | all | `fixtures` \| `erp` \| `storefront` |
| `DJANGO_API_BASE_URL` | erp, storefront | e.g. `http://127.0.0.1:8000/api/v1` |
| `MEDIA_ORIGIN` | erp, storefront | where the backend serves `/media/...`; the site streams it from its own address |
| `ERP_SERVICE_EMAIL`, `ERP_SERVICE_PASSWORD`, `ERP_TENANT_ID` | erp | read-only service account + tenant `public_id` |
| `STORE_CREDENTIALS_MAP` | storefront | JSON `{"shop.com.np":{"key":"<key_id>:<secret>","tenant":"<tenant id>"}}`; the admin app shows it when a key is made |
| `REVALIDATE_SECRET` | erp, storefront | optional HMAC secret (16+ characters) for `POST /api/revalidate`; unset = off |
| `STORE_HOSTS` | erp | comma-separated domains this tenant is served on; any other host gets a 404 |
| `DEV_HOST_OVERRIDE` | dev | which store `localhost` renders |
| `DEV_LAN` | dev | `1`: private LAN addresses (a phone on your Wi-Fi) also render `DEV_HOST_OVERRIDE` ([phone check](reports/device/PHONE_CHECK.md)). Never in a deployment |
