# Phase V: Visual Proof (two scenarios, one engine)

> **Update 2026-12-20:** after V0 the founder asked for one scenario. **B (The
> Shutter) is being built** ([ADR 0009](../decisions/0009-build-scenario-b-shutter.md));
> A is frozen on paper. The V1–V6 ladder below still applies to B and is
> scheduled in [BUILD_PLAN.md](BUILD_PLAN.md) (M3 = V1, M4 = V2, M5 = V3,
> M6 = V4/V5, M8 = V6).

The visual story has one job: make a shopper want *this* garment and act on
it, in a way the owner is proud to put her name on. We do not bet on one
idea. We build **two opposite visual scenarios** to the same finish on the
same engine. The founder chooses between them **after the whole website
exists**, using field evidence, not mood boards.

> Why this "surely works": nothing here guarantees taste. What it guarantees
> is that a failing idea fails **early and cheaply**, on paper or in a grey
> animatic, before any money goes into generation, and that the engine
> cannot overfit to one look, because two looks use it from day one.

---

## 1. The two scenarios

Both keep the same rooms, routes and commerce (Foyer, Gallery, Plinth,
Atelier, Counter, Street, unlisted Back Room). They differ in place,
material, light, pacing and threshold. That is enough to pass the
five-differences rule.

| | **A: The Gallery** | **B: The Shutter** |
|---|---|---|
| Idea | The garment is exhibited like a work in a quiet architectural building | The familiar Nepali street shop, opened at dawn and made beautiful |
| Why a shopper buys | Desire and perceived value: "this is worth NPR 4,850" | Recognition and trust: "this is a real shop, I could walk in" |
| Why the owner signs | Pride: her clothes look like a studio's | Ownership: it is *her* shop, better, tied to her real branch |
| Pace | Slow dollies, long holds | Hard cuts, short holds, one long dusk moment |
| Signature moment | One garment alone on a plinth in raking morning light | The shutter rising; the rooftop at dusk over the valley |
| Risk to watch | Cold or elitist for TikTok shoppers; "not mine" for a New Road shop | Kitsch, clutter, cliché; must stay restrained |
| Flexes across | Formalwear (dark gallery) ↔ womenswear (bone atelier) | Streetwear (concrete) ↔ traditional (textile shop) |

Folders: `story/scenarios/A-gallery/`, `story/scenarios/B-shutter/`. Each holds:

| File | Contents |
|---|---|
| `CHARTER.md` | Scene Charter, the shopper promise, the owner promise, why it sells, how it flexes per archetype and the four tokens, risks |
| `BIBLE.md` | Keyframes K01…Kn: room, camera, light, materials, what waits empty, stations, move to next, duration, loop closure, frame-budget estimate per room |
| `STORYBOARD.md` | Beat-by-beat at 390×780 and 1440: scroll %, what the world shows, what DOM is on screen, where the first garment lands, the timed path to order intent |
| `PROMPTS.md` | Environment-only generation prompts per keyframe + negative prompts + consistency rules (lens, light from left, palette neutral to tokens) |
| `REVIEW.md` | Scorecards from the owner, shopper and feasibility reviewers, and what changed |

## 2. The ladder (each step is cheaper than the next and can stop the line)

| Step | What | Cost | Proves | Kill / fix criterion |
|---|---|---|---|---|
| **V0 Paper** | Charter, Bible, Storyboard, Prompts for A and B (agents) → three reviews → revision | Text only | The story makes sense for owner and shopper; obeys the law; fits budgets on paper | Any law violation; any scorecard item < 3/5 without a fix |
| **V1 Animatic** | The storyboard running in the real app: flat token-colour plates as rooms, **real garment cut-outs** at stations, real DOM buy controls, real scroll | Code only, no generation | Pacing; 390×780 contract at every station; first garment in the first screen or first scroll; 12-second path | 12-second test fails in 3 of 5 runs; a station can't hold a garment at ≥ 70% height |
| **V2 Keyframes** | Generate the stills for Foyer, one Gallery station and the Plinth, both scenarios. Founder approves. Real garment photos composited onto the stills by script | Generation + founder time | Real phone photos look *placed*, not pasted: light and shadow agree | Composites look pasted-on after two room revisions → change the room's light/contrast, never the garment |
| **V3 T0 complete** | All approved keyframes → depth plates; both scenarios fully shoppable in T0 | Generation + code | ≤ 450 KB, no-JS, reduced motion, LCP on the reference phone | Budget overrun with no plate cut that keeps the story |
| **V4 One clip** | One room's clip per scenario through the density ladder | Generation + measuring | Scrubbing smoothness vs bytes on a mid-range Android over Slow 4G | Visible stalls at the affordable density → more hard cuts / shorter clip (ADR) |
| **V5 Full sequence** | All clips, T1/T2, runtime light (night tint, festival, open/closed) | Most expensive | The whole building, loop closes | Heap or budget gates red |
| **V6 Field test** | After G3/G4: both scenarios on real phones in Nepal; 5 shoppers + 2 owners each | Travel/time | Which one sells and which one owners want | n/a. This is the choice |

Nothing is generated before V0 passes. Nothing is clipped before V2 approval.

## 3. Scorecards (used at every step)

Score 1–5. Evidence required for every score (a screenshot, a timing, a quote).

**Owner (the person we sell the platform to)**
- O1 It looks like *her* brand, not a template, with her colours, photos and words.
- O2 She can run it with a phone, a white wall and a window (the shoot guide is enough).
- O3 New brand on this scenario in ≤ 3 working days, by data and photos only.
- O4 It makes her prices feel justified next to Daraz and TikTok sellers.
- O5 It sends people to her channels: WhatsApp, Viber, her real shop.
- O6 She would put the link in her TikTok/Instagram bio tonight.

**Shopper (the person who buys the clothes)**
- S1 Within 5 seconds, without reading, she knows what kind of clothes this shop sells.
- S2 The first real garment appears on the first screen or after one scroll.
- S3 Garment → order intent (Add to Bag or WhatsApp) in ≤ 12 s on a mid-range Android, Slow 4G.
- S4 Trust is visible without hunting: price with VAT, COD, real address, real seller.
- S5 A week later she can describe one moment (the "one door, one garment" test).
- S6 It never makes her wait, guess, or fight the page; the story yields to shopping on demand.

**Law and feasibility**
- L1 No AI garment, mannequin-with-garment, or anything readable as stock.
- L2 One raking key from the left everywhere; composited shadows fall right.
- L3 Commerce DOM never covered; garment never tinted or overlaid.
- L4 Budgets: T0 ≤ 450 KB, home scene ≤ 1.5 MB, per-tier frame caps stated.
- L5 Works as data: switching scenario or brand is config, not code.
- L6 Reduced motion / no-JS / WebGL-blocked versions are designed, not degraded.

**Persuasion rules** (the story sells, honestly): desire comes from light,
space and the garment's own detail. Trust comes from real facts. It never
comes from fake scarcity, countdowns, "Hurry", hidden prices or invented
reviews. A true low-stock line ("2 left in M") is allowed because it is a fact.

## 4. The agents

Defined in `.claude/agents/` (role cards; also usable as briefs for any agent tool):

| Agent | Role | Writes |
|---|---|---|
| `visual-director` | Authors one scenario end to end (one instance per scenario, run independently so they don't converge) | `story/scenarios/<id>/{CHARTER,BIBLE,STORYBOARD,PROMPTS}.md` |
| `owner-advocate` | Reviews both scenarios as the seller would; scores O1–O6 with fixes | Review notes → `REVIEW.md` |
| `shopper-advocate` | Reviews both as a Gen-Z Nepali shopper on a 4G Android; scores S1–S6 with fixes | Review notes → `REVIEW.md` |
| `feasibility-engineer` | Checks law, budgets, stations, tiers, data-driven-ness; scores L1–L6 with fixes | Review notes → `REVIEW.md` |

Run order per step: directors (parallel) → three reviewers (parallel) → directors revise → founder reads.

## 5. How the choice works (later)

- A world config gets `story: "A-gallery" | "B-shutter"`. Rooms, routes, commerce and data are identical, so switching is one field.
- Both scenarios are kept build-ready until V6. After the founder's choice, the other is archived (assets moved out of `public/`), and its docs stay for future stores.
- The choice is recorded as an ADR with the V6 evidence attached.
