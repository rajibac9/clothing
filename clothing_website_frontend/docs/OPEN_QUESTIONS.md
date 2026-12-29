# Open Questions and Conflicts

Things the documents leave unresolved or contradict. Each gets an owner and
an answer recorded here, or an ADR in `decisions/`.

## Blocking

| # | Question | Why it matters | Blocks |
|---|---|---|---|
| Q1 | **Appendix A (Scroll Story Bible) was never supplied.** Now being replaced by two agent-drafted scenario Bibles (`story/scenarios/`). They still need founder approval at V2 before any generation. | No keyframes can be generated without approval. | V2 / Phase 2 |
| Q2 | ✅ Resolved 2026-12-20: Google Gemini platform for stills (`gemini-3-pro-image`) and C1 (`veo-3.1-generate-001`), [ADR 0015](../decisions/0015-gemini-platform-for-generation.md); no fallback tool. Before the first paid call: items F1–F5 in [research/generation/q2-tools-and-licences.md](../research/generation/q2-tools-and-licences.md). Was: which generation tool(s), and are their terms OK for commercial use on store sites? | Licence risk on every frame. | Phase 2 (M4) |
| Q3 | ✅ Not needed 2026-12-28: real shops use the `storefront` driver and a store key, not a staff login ([ADR 0033](../decisions/0033-orders-on-the-site-and-one-backend.md)). Was: who creates the read-only ERP service role/user per tenant? Exact codes are now known (BACKEND_INTEGRATION.md §3.1): no system role matches, so a custom role is needed (`POST /api/v1/roles/`), assigned to the bot's membership. | `erp` driver cannot authenticate otherwise. The driver is built and tested against a derived fake; only this blocks G1a on real data. | M1 (G1a) |
| Q4 | ✅ Built 2026-12-28 ([ADR 0033](../decisions/0033-orders-on-the-site-and-one-backend.md)). Was: who builds `apps/storefront` in `clothing/backend`, and when? (Hand-off list: BACKEND_INTEGRATION.md §9) | Checkout, OTP, payments, multi-domain. | Phase 4 |
| Q5 | ✅ Built 2026-12-28: Website page and a product's Website tab in the admin app. Was: who builds the owner editors for `Tenant.settings.fashion_space` and `metadata.storefront` in `clothing_admin_frontend`? | "Owner never opens code" fails without them. | Phase 6 |

| Q12 | ✅ Resolved 2026-12-20: ADR 0008 accepted under the founder's delegation, with a 3.0 MB desktop walk cap added. Was: **Approve ADR 0008?** It defines what the "home" byte budget counts (first room ≤ 1.5 MB, whole walk ≤ 3.0 MB on T1 phone) and changes motion-frame sizes from the master prompt's 960w/1600w to 540×1080 / 960×600. | Without it, scenario A fails its budget 3.8× and frame arithmetic can't be signed off. | V0 sign-off |

## Needs a decision

| # | Question | Current proposal |
|---|---|---|
| Q6 | Background removal for cut-outs: where does it run (owner's phone app, a script in this repo, a backend job, a paid API)? | Interim: owner or we upload a transparent PNG/WebP as a separate image; a script in `scripts/` can batch it. Decide before Phase 3. |
| Q7 | Media hosting: backend serves `/media` from local disk only (not in production). CDN/R2 when? | `next/image` against `MEDIA_ORIGIN` for now; measure VPS CPU. |
| Q8 | ✅ Resolved 2026-12-28: new products are tax-inclusive (founder: prices always include VAT). Was: products currently default to `tax_inclusive = false`. Fix the data, or have the backend treat `TaxSettings.prices_include_tax` as authoritative? | Frontend hides non-inclusive pieces when tax is enabled (BACKEND_INTEGRATION.md §3.5). The backend team should decide the long-term rule. |
| Q9 | Are frame-sequence bytes affordable on 4G? (SCROLL_STORY.md §3) | Prove in the G1b spike; fallback is more hard cuts and fewer frames. |
| Q10 | Fonts: which families (Latin + Devanagari pairs) per archetype, licensed for web/commercial? | Research in `research/fonts/` during Phase 0. |
| Q11 | Should this folder become its own git repo, or live inside `clothing/` next to the admin frontend? | Own repo (independent deploy, different language and toolchain). |
| Q13 | A shop that is **not VAT-registered** (`TaxSettings.tax_enabled = false`): the law says every price shows `INCL. VAT`, but there is no VAT in its price. | **`INCL. VAT` is the label** (founder, 2026-12-27: "inclusion vat seems good to me"). A shop with tax switched off shows the bare price with no tax words, because `INCL. VAT` would be untrue there; the separate `FINAL PRICE` label is gone. Still worth a lawyer's look before the first shop without VAT goes live. |
| Q14 | A hidden or deleted piece or collection returns HTTP **200** (soft 404) with `noindex` and the store's own "not here" page, readable without JavaScript. Addresses no store has are a real 404 (ADR 0025). No content leaks (checked: only the URL slug appears). | Accept for now; `noindex` is set. Revisit if search consoles flag soft 404s; the fix is moving the existence check into the proxy, which costs a backend call per uncached request. |
| Q15 | Riders pay the cash for **every** shop into the platform's one courier account. How, and how often, does each shop get its money? ([ADR 0034](../decisions/0034-parcels-by-courier.md)) | Send for one shop only until this is decided. Next would be a report per shop: collected, minus courier charges. |

## Resolved conflicts (recorded so nobody re-litigates)

| Conflict | Resolution | Source of authority |
|---|---|---|
| Spec allows `backdrop-filter` for the nav veil; master prompt bans glass blur | No `backdrop-filter` anywhere; flat `--veil` | Master prompt §4.3, §10 |
| Spec makes `--earth` optional; master prompt says four tokens | Four tokens, all required | Master prompt §4.2 |
| Spec T0 = plates baked from the live scene; master prompt T0 = approved keyframe stills | T0 plates come from approved keyframe stills | Master prompt §7.4 |
| Spec Layer 1 = hand-built Three.js rooms; master prompt = generated frame sequences | Hybrid engine: generated backdrop + code-composited real garments at stations | ADR 0003 |
| Spec validator requires ≥ 12 secrets; owner may switch secrets off | ≥ 12 only when `secrets.enabled` | Master prompt §8 (owner sovereign) |
| Specs name the project `fashion-space/` | This folder is that project: `clothing_website_frontend/` | Founder instruction |
| Backend spec assumes Redis, Celery, CDN | Not present in the backend today; treated as backend hand-off items | Live code (BACKEND_INTEGRATION.md §1) |
