# 0018: Demo stores use licensed stock photos and videos of real clothes (Pixabay); nothing is generated

- Status: Accepted. Sources amended by [0029](0029-front-and-back-you-can-see.md) (Wikimedia Commons, for front and back pairs)
- Date: 2026-12-20
- Deciders: founder ("licensed stock photos", then Pexels; Pixabay after Pexels paused new API keys), engineering

## Context
The site is sold to shop owners first, so the demo stores need photos of clothes, in every category, that look good
enough to sell the product. The fixture catalogues have no images ("Photo coming" everywhere). The founder asked for
"dummy photos of clothes". Law 7 says AI never makes a garment, with no demo exception, so generated garment images
were ruled out and the founder chose licensed stock photos instead.

Sources tried, in order:
1. **Wikimedia Commons** (free licences, no key). Its search results were unusable for a sales demo: museum shots of
   labels and collars, 1950s archive photos, celebrities, swimwear, wrong matches ("hoodie" returned hooded crows).
   About one usable photo per category, almost no video. Its scripts were dropped.
2. **Pexels** (the founder's choice). New API key issuance was paused on 2026-12-20, so no key could be obtained.
   Its script was dropped.
3. **Pixabay**: free key with a free account, a "fashion" category, photos and video files. Chosen.

## Decision
- **Source:** Pixabay (Content License summary: https://pixabay.com/service/license-summary/; API:
  https://pixabay.com/api/docs/), through `PIXABAY_API_KEY`: server-only, dev scripts only, in `.env.local`, never
  committed, never `NEXT_PUBLIC_`.
  - Free for commercial use, modification allowed, attribution not required.
  - Not allowed: selling or distributing the files on a standalone basis; misleading or deceptive use; immoral or
    illegal use, especially of recognisable people; using content as a trademark or business name; commercial use of
    content showing recognisable trademarks or logos (so samples with visible brand logos are rejected at review).
  - API terms: no permanent hotlinking (files are downloaded and served from `public/`); cache requests for 24 h; no
    systematic mass downloads (one search per category, only reviewed picks downloaded); show where the media comes
    from (the credits page).
  - `largeImageURL` (max 1280 px) is the largest size a standard key gets: enough for the 554 px station box at 2×.
- **Real clothes only (law 7).** Every sample is a photograph or video of real clothing on a real person, mannequin
  or hanger. Pixabay also hosts AI-generated images, so: photos only (`image_type=photo`), film only
  (`video_type=film`), anything tagged as AI/generated/render is dropped by the script, and every pick is looked at
  on a contact sheet before it ships. Nothing is generated, drawn or retouched into a different garment.
- **Demo stores only.** Samples live under `public/assets/samples/` and are used only by stores whose world has
  `demo: true` (the two fixture stores). Every page of a demo store ends with "Demo store · sample photos of real
  clothes from Pixabay · Photo credits"; each image's alt text says "(sample photo)" and its caption names the
  author. A real shop never sets `demo` and never ships with samples: its pieces use its own photos from the backend.
- **Provenance is data.** Each shipped file has an entry in `public/assets/samples/CREDITS.json`: Pixabay id and page
  URL, author and profile URL, licence, category, and the download date. `/credits` (demo stores only; 404
  elsewhere) lists every piece shown with a sample photo, its author and source, and says the people shown are not
  connected with the shop. Demo pieces are data in `scripts/samples/demo-pieces.json`, merged into the fixture
  catalogues by `scripts/samples/build-demo-catalogue.mjs`: names and colours describe what each photo shows, fabric
  origins stay null (never invented).
- **Looked at before shipping.** `scripts/samples/pixabay.mjs` finds candidates per category
  (`scripts/samples/categories.json`, 34 categories across streetwear, formal, womenswear and traditional);
  `scripts/samples/sheet.mjs` draws contact sheets; only reviewed picks are downloaded. Downloads go to a fresh
  temporary folder first (untrusted data) and are re-encoded by sharp before anything is copied into `public/`.
- **Videos** (for the "worn while scrolling" direction) come from the same source under the same rules
  (`pixabay.mjs --videos`).

## Consequences
- The demo looks like real fashion photography and stays inside the law.
- Coverage of Nepali traditional wear (daura suruwal, gunyu cholo, haku patasi) is likely thin. Where no honest match
  exists, the category shows "Photo coming" rather than a mismatched photo, and a pilot shop's own photos fill it
  later.
- Recognisable people appear in a fake shop. The **Sample** mark and the credits page keep that honest, and no
  sample is used in a real shop's advertising.
- Copyright stays with the authors. If Pixabay removes a file, we remove it too.

## Result (2026-12-20)
34 categories searched; 272 candidates reviewed on contact sheets; **30 photos shipped** (2.8 MB, WebP, ≤ 1280 px).
Rejected: brand logos (e.g. "Armani"), drawings, heavy photo edits, a shirtless shot, and every Nepal result: they
were documentary portraits of real elderly villagers, not models, and using them as a fake shop's models would be
misleading. So **daura suruwal, dhaka topi, gunyu cholo and haku patasi have no sample** and show "Photo coming".
Four AI-tagged hits were dropped by the script.

### Films (2026-12-21, for the Gallery demo, ADR 0019)
Six categories searched with `--videos` (dress, coat, jumpsuit, sari, lehenga, kurta salwar); 48 candidates reviewed
on contact sheets, three downloaded and looked at frame by frame, **two shipped** (`scripts/samples/clips.json`,
cut by `scripts/samples/clip.mjs`): a camel overcoat (Pixabay 140828) and a royal-blue tiered maxi dress (146135),
5 s each, 720×1080, 318 KB and 638 KB. Their demo pieces were renamed and recoloured to match the films (the
overcoat had been a pink coat on a hanger; the dress a mustard wrap dress), and each piece's photo is the film's own
last frame. Rejected: a sea-front clip that ends on a face close-up and empty water; a real wedding with a real
bride; close-ups (lipstick, hands); garments not in the category. No sari, lehenga or kurta film qualified, so
tana-bana has no film.

## Evidence / verification
- Pexels and Pixabay licence and API terms read on 2026-12-20 (links above). Pexels key issuance paused: reported by
  the founder, 2026-12-20.
- To verify when the key is set: candidates per category, AI-tag drops, the contact sheets, CREDITS.json entries, and
  the credits page in both demo stores.
