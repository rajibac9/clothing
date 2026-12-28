# Q2: generation tools and their terms (research note)

- Checked on: 2026-12-20 (by Claude, desk research only)
- Status: **accepted 2026-12-20**: the founder chose the Gemini platform
  ([ADR 0015](../../decisions/0015-gemini-platform-for-generation.md)). The OpenAI fallback in §3 is **not** adopted.
  Nothing has been generated. Generation still needs G1b passed and a Bible row in `story/APPROVALS.md`
  ([ADR 0014](../../decisions/0014-m4-prep-before-g1b-evidence.md)). Items F1–F5 (§4) must be answered before the
  first paid call.
- Scope: environment keys K01–K10, the inpaint K01b and the clip C1 for scenario B
  ([PROMPTS.md](../../story/scenarios/B-shutter/PROMPTS.md)). **Garments never go to any tool** (law 7). Cut-outs are
  composited locally by code, so no store photo is ever uploaded to a generator.
- Not legal advice. Every "verified" line below was read on the vendor's own page on the date above. "Secondary" means
  only third-party summaries were found; treat those as unconfirmed.

## 1. What the pipeline needs (from PROMPTS.md)

| # | Need | Source |
|---|---|---|
| N1 | Square 1:1 master, ≥ 2048 px | PROMPTS §1.1 |
| N2 | K01b changes **only** the opening rectangle of K01a, so P1 and P2 register to the pixel | §1.7 |
| N3 | C1: image-to-video with **fixed first frame (K08) and last frame (K09)**, 3.0 s, 24 fps (72 frames), constant speed; exported 540×1080 and 960×600 | §4 C1 |
| N4 | Sidecar records tool, model + version, seed, prompts, edits, upscaler, date, operator | header |
| N5 | Non-generative ×2 upscale (Lanczos + unsharp 0.4 px) | §1.1 |
| N6 | Commercial use on many store sites (one per tenant), ideally with IP indemnity; inputs not used for training | Q2 |

## 2. Findings per tool

| Tool | N1 square ≥ 2048 | N2 inpaint | N3 first + last frame | N4 seed | N6 terms | Verdict |
|---|---|---|---|---|---|---|
| **Google Gemini platform (Vertex AI)**: `gemini-3-pro-image` stills, `veo-3.1-generate-001` video | ✅ 2K = 2048×2048 at 1:1; GA since 2026-05-28; retires "2027-05-28 or later" | ⚠️ conversational edit, no mask found | ✅ `image` + `lastFrame`, GA (since 2025-11-17); 16:9 or 9:16; 720p/1080p; retires "2027-05-04 or later" | ⚠️ not confirmed for either model | ✅ verified: indemnity for paid use of GA Gemini/Imagen/Veo, **unmodified output only**; no training on customer data without permission | **Recommend** |
| **OpenAI** `gpt-image-2` (stills only) | ✅ any size, edges ≤ 3840, multiples of 16; 2048×2048 fits | ⚠️ mask is "prompt-based" and "may not follow its exact shape"; whole image is redrawn | — (no video candidate researched) | ❌ not documented | ✅ verified (Business Terms, eff. 2026-01-01): customer owns Output; IP indemnity for the Services (exclusions: combinations, modifications by others, customer content); no training on customer content by default | Fallback for stills |
| **Adobe Firefly** | secondary only | ✅ Generative Fill (API) | secondary: first + last frame, 1080p, 5 s, 24 fps | unknown | ✅ official: indemnity only through a purchased **enterprise entitlement**, "select" workflows; secondary: partner models excluded | Defer (needs an enterprise contract) |
| **Black Forest Labs FLUX API** (Kontext / Fill) | secondary | ✅ Fill | — | secondary | ⚠️ verified (API Service Terms, rev. 2026-08-04): BFL "may use Inputs and Outputs to train"; no indemnity on that page; secondary: commercial use allowed | Reject |
| **Runway** | — | — | secondary sources disagree on last-frame support | — | secondary: may train on inputs and outputs (perpetual licence); no indemnity; API apps must show "Powered by Runway" | Reject |
| **Midjourney** | secondary | secondary (editor) | — | — | secondary: no public API; ToS bars automation; companies (or their staff) over USD 1 M revenue need Pro/Mega to own output; no indemnity; licence back to Midjourney | Reject |
| Kling, Luma | not researched beyond a passing mention (Kling offers an optional last frame) | | | | terms not read | Not a candidate until researched |

### Things the research turned up

1. **Models churn fast.** In 2026 Imagen was shut down in the Gemini API, and the Veo 3.1 *preview* models were shut down
   on 2026-10-22. Only GA model IDs on the Gemini platform carry retirement dates (above). So:
   - pin the exact GA model ID in every sidecar;
   - **archive the unmodified original** of every accepted output (it is also what the indemnity covers, see 3);
   - finish K01–K10 and C1 well before the earliest retirement date, or plan to re-approve on a new model.
2. **No candidate gives a pixel-exact inpaint.** OpenAI says its mask is guidance only; Gemini edits conversationally.
   N2 therefore can't be trusted to the tool. **Our code enforces it**: generate K01b as an edit of K01a, then build
   the delivered K01b as K01a with only the opening rectangle (plus a 2 px feather) replaced from the edit output.
   A check script diffs K01a and K01b outside the opening and fails above 0. This is the same rule for any tool, so
   the tool choice no longer depends on mask quality.
3. **The indemnity covers unmodified output only** (Google §20(i)(i); OpenAI excludes modifications by others). Every
   plate is modified (crop, ×2 upscale, K09 split, K08 derived). We keep the unmodified originals next to the sidecars
   so a claim can point at what the tool produced. Whether a crop counts as "modified" for the indemnity is a question
   for a lawyer (open item F2).
4. **C1 doesn't map 1:1 onto Veo's options.** Veo takes 16:9 or 9:16 frames, and the 3.0 s length was not confirmed
   (durations weren't on the pages read). Plan:
   - two generations, desktop at 16:9 and phone at 9:16, each fed the matching crops of K08 and K09;
   - if 3.0 s isn't offered, generate the nearest longer length and retime uniformly to 72 frames (first and last kept);
   - the existing reject rules still apply (frame 72 vs K09, parapet wobble ≤ 2 px), and the fallback stays the plate
     push that is already built.
5. **Gemini's "UPSCALE" task is generative** and must not be used (N5). The upscale stays in our own script with
   `sharp` (Lanczos 3 + sharpen), which is already pinned ([deps/sharp.md](../deps/sharp.md)). No new dependency is
   needed.
6. **Provenance.** The Gemini platform lists C2PA content credentials for Veo 3.1. Keep any credentials and watermarks
   intact on the archived originals. Whether they survive our AVIF/WebP exports is untested (open item F4).

## 3. Recommendation

Use **one paid Google Cloud project on the Gemini platform** for both stills (`gemini-3-pro-image`, 2K, 1:1) and C1
(`veo-3.1-generate-001`, first + last frame, 1080p).

- It is the only candidate that covers N1 and N3 under one set of terms.
- Those terms were read first-hand: indemnity for paid GA use, and no training on customer data.
- N2 is solved in code (finding 2), so the lack of masks doesn't matter.
- **Fallback for stills:** OpenAI `gpt-image-2` under the Business Terms. A frame from either tool goes through the same
  review (PROMPTS §5) and sidecar.

Do **not** mix tools inside one registered pair (K01a/K01b, K09/K08/C1). Lighting and grain have to match.

## 4. Open items for the founder (before any spend)

| # | Item |
|---|---|
| F1 | ✅ Recommendation accepted (Gemini platform only, ADR 0015). Still open: who owns the Google Cloud project and its billing? |
| F2 | Have a lawyer read Google's Service Specific Terms §20 (and OpenAI Business Terms §13 if the fallback is used) on these points: modified output (crops, upscales, splits); trademark exclusion; whether tenants (store owners) are covered when the plates appear on their sites. |
| F3 | Budget cap per scenario. Stills list at about USD 0.134 per 2K image (secondary, Google pricing page via search; Veo pricing not checked). Fix the cap before the first call. |
| F4 | Decide whether we disclose AI-made backgrounds on store sites (C2PA kept on originals, a line in the footer, or both). |
| F5 | Re-verify this note on the day of the first call. These terms changed several times in 2026. |

## 5. Sources (read 2026-12-20)

- Google Cloud Service Specific Terms, §18 (training restriction) and §20 (generative AI, indemnity): https://cloud.google.com/terms/service-terms
- Google, Generative AI indemnified services (last modified 2026-12-11): https://cloud.google.com/terms/generative-ai-indemnified-services
- Veo 3.1 model page (GA IDs, retirement dates, C2PA): https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/veo/3-1-generate
- Veo first and last frames: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/video/generate-videos-from-first-and-last-frames
- Gemini 3 Pro Image model page: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-pro-image
- Gemini image generation and model lifecycle: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/image-generation and https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/model-versions
- Gemini API: Imagen shut down, Veo 3.1 preview shut down 2026-10-22: https://aistudio.google.com/docs/imagen and https://aistudio.google.com/docs/video
- OpenAI Business Terms (effective 2026-01-01): https://openai.com/policies/business-terms/
- OpenAI image generation guide (sizes, masks, input fidelity): https://developers.openai.com/api/docs/guides/image-generation
- Black Forest Labs FLUX API Service Terms (rev. 2026-08-04): https://bfl.ai/legal/flux-api-service-terms
- Adobe Firefly business FAQ and Firefly Services product guide (indemnity through enterprise entitlement): https://business.adobe.com/products/firefly-business/firefly-ai-approach and https://www.adobe.com/cc-shared/assets/pdf/business/teams/sdk/firefly-services-productguide.pdf
- Secondary (not confirmed on vendor pages): Midjourney ToS summary https://terms.law/ai-output-rights/midjourney/ ;
  Runway terms summary https://themusic.tech/company/runway ; Firefly Video specs https://thevideogenlab.com/matchups/adobe-firefly-for-ai-video-review/ ;
  BFL Kontext pro summary https://archibal.ai/models/black-forest-labs/flux-1-kontext-pro/via-bfl
