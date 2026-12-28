# 0015: Scroll-story generation runs on the Google Gemini platform (closes Q2)

- Status: Accepted
- Date: 2026-12-20
- Deciders: founder ("Accept the Q2 proposal, use Gemini platform"), engineering

## Context
OPEN_QUESTIONS Q2 asked which image/video generation tool to use, and whether its terms are fine for commercial use on
store sites. The research note
[research/generation/q2-tools-and-licences.md](../research/generation/q2-tools-and-licences.md) (checked 2026-12-20)
compared Google, OpenAI, Adobe, Black Forest Labs, Runway and Midjourney against PROMPTS.md:
- square masters ≥ 2048 px;
- an inpaint registered to K01a;
- clip C1 with fixed first and last frames;
- a sidecar per output;
- a non-generative upscale;
- commercial terms.

## Decision
- **Tool:** one paid Google Cloud project on the Gemini platform (Vertex AI).
  - Stills K01–K10: `gemini-3-pro-image`, 2K, 1:1 (2048×2048).
  - Clip C1: `veo-3.1-generate-001`, first + last frame, 1080p. Two runs, desktop 16:9 and phone 9:16, each fed the
    matching crops of the derived K08 and of K09.
  - Only GA model IDs. No free tier, preview models or AI Studio keys: Google's indemnity covers paid use of GA
    services only.
- **Fallback for stills is not adopted.** OpenAI `gpt-image-2` was proposed as a fallback, but the founder chose the
  Gemini platform alone. Any other tool needs a new decision and a fresh check of its terms.
- **Rules that come with it:**
  - Registration is enforced by code. K01b = `scripts/register-inpaint.mjs` (K01a outside the opening). K08 is derived
    from the K09 split, never generated.
  - Upscaling stays in our own script (`sharp`, Lanczos 3 + unsharp). Gemini's "UPSCALE" task is generative and is
    not used.
  - Keep the **unmodified original** of every accepted output next to its sidecar, with its C2PA/SynthID marks
    intact. The indemnity covers unmodified output only.
  - Every sidecar records the exact model ID, the date, the request parameters (including seed, if the API takes
    one) and the response/operation ID.
  - One registered set (K01a/K01b; K09/K08/C1) comes from one model version.
  - No garment, garment photo or store photo is ever sent to the tool (law 7). Composites happen locally.

## Consequences
- Q2 is closed. Generation is **still blocked** until G1b passes and the founder writes a Bible row in
  `story/APPROVALS.md` ([ADR 0014](0014-m4-prep-before-g1b-evidence.md)).
- These must be answered before the first paid call (note §4):
  - F1: who owns the Cloud project and billing;
  - F2: a lawyer's read of Service Specific Terms §20 on modified output and tenant use;
  - F3: a budget cap;
  - F4: whether to disclose AI-made backgrounds;
  - F5: re-checking the terms on the day.
- Retirement dates: `veo-3.1-generate-001` "2027-05-04 or later"; `gemini-3-pro-image` "2027-05-28 or later". Finish
  one dressing's K01–K10 and C1 well before then, or plan to re-approve on the successor model.
- Gemini edits conversationally, with no masks. The registration script makes that safe for K01b. Other in-place
  fixes go through a full re-generation and review, never a local patch by the tool.

## Evidence / verification
- Sources and the per-tool table: the research note (§2, §5).
- Registration and composite tooling are tested on synthetic images (`tests/unit/composite.test.js`).
- To be verified at the first approved run: the exact `durationSeconds` choices and whether a seed is accepted for
  each model; whether C2PA marks survive our exports.
