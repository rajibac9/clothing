# B: The Shutter. Per-archetype structure (Bible rev 1.2 proposal, paper)

> **Status: approved 2026-12-20** (story/APPROVALS.md) and folded into BIBLE rev 1.2 §10, STORYBOARD §1b and PROMPTS
> rev 1.2. This file keeps the rationale, byte maths and risks. One correction made while folding: textile **K02** also
> needed a door-leaf clause (PROMPTS rev 1.2). Nothing here is generated. It answers the red Template Test
> ([reports/visual/template-test.md](../../../reports/visual/template-test.md)): 1 of 9 dimensions differ between the
> two fixture stores today.
>
> **Principle:** one story, one engine, four profiles. A profile is chosen by `world.archetype`. Profiles change the
> structure, not just the materials. The dressing (`scene.dressing`) still chooses the materials. **No new keyframes:**
> every profile uses today's 20 masters (10 keys × 2 dressings).

---

## 1. Why today's B fails

Both stores walk the same seven beats over the same stations, with the same rooms, footer and nav. The dressing changes
plaster, posts and type, and only the type is one of the nine dimensions. DESIGN_SYSTEM §9 needs structure.

## 2. Profiles

**Streetwear ("Concrete Room") is today's walk, unchanged.** Every STORYBOARD timing, the 390×780 measurements and the
V1 evidence stay valid for it. The change is all on the traditional side, plus small mappings for the other two
archetypes.

| Dimension (§9) | **Streetwear** (concrete) | **Traditional / bridal** (textile) | Formalwear (concrete) | Women's contemporary (textile) |
|---|---|---|---|---|
| **Room set** | Shutter · Rail · Counter · Roof | Shutter · Rail · **Atelier** (when `rooms.atelier.enabled`) · Counter · Roof | as streetwear | as traditional |
| **Home section order** | B0 → B3 door → B4 → B5 rail → (B5b up close) → B6 index → B7 roof → B8 loop | B0 → B3 door → **B6 index, "the register"** → (B5b up close) → B4 rail → **B4a atelier cut** (if enabled) → B5 rail → B7 roof → B8 loop | B0 → B3 → B5b → B4 → B5 → B6 → B7 → B8 | as traditional, without B4a |
| **Threshold type** | **Roll-up:** P2 rises (today) | **Fold:** wooden plank doors (*dailo*) fold aside from a centre seam; the same P2 file drawn as two half-clips moving out | Roll-up + a 900 ms light hold on B3 | Fold |
| **Type pairing** | Tall condensed / grotesk (today) | Calligraphic serif / warm sans (today) | Editorial serif / grotesk | Soft serif / humanist sans |
| **Layout recipe mix** | `rail` stations, `cut`, `index` | `rail` stations, `index` **early**, **`offset-5-7`** (B4a: K06 in cols 1–5, process caption in 7–12), `detail-strip` before the rail | `offset-3-9` up close first, `rail`, `index` | `rail`, `index`, `detail-strip` |
| **Camera rail** | door → rail-a (x 0.36) → rail-a (x 0.62): short and quick | door → **rail-b** (by the sal post) → rail-a (x 0.62): a glide along the wall towards the back | door → rail-a → rail-a | door → rail-b → rail-a |
| **Light quality** | **Hard:** shadow softness 0.4, grazing 15–20° | **Soft:** softness 0.8, grazing 25°, −0.3 EV on K02–K04 | Hard, −0.3 EV | Soft |
| **Nav (Plan placement)** | Bar: `Rail · Visit · Bag` | Bar: `The collection · Visit us · Your bag` (same places, new phrasing) | as streetwear | as traditional |
| **Footer composition** | Rooms (numbered) → legal | **Colophon** (`Woven in {town}, sewn in {city}`, from data) → **branches** (every location: hours and link) → rooms → legal | Rooms → legal | Colophon → branches → rooms → legal |

Every row stays within the law:
- one raking key from the left (light varies in softness and angle, never in side);
- empty and waiting (K06's table keeps its bare right half, PROMPTS acceptance);
- commerce in the DOM;
- the clock script still decides open/closed. "Fold" rests 15% open and 0% closed, the same truth as "roll-up".

## 3. All of it is data

Selected per store, so onboarding never needs a code change:

| Choice | Selected by | Lives in |
|---|---|---|
| Profile | `world.archetype` (already validated) | `B_SHUTTER.profiles[archetype]` in the story manifest |
| Walk order, recipes, rail stations | profile | `profiles[…].walk` (beats.js `HOME_WALK` becomes the streetwear walk) |
| Atelier room and B4a | `world.rooms.atelier.enabled` (exists) | profile + world; dropped when off, like B5b without detail stills |
| Threshold `roll-up` / `fold` | profile | `profiles[…].threshold`; the P2 motion is chosen from it |
| Light softness and grazing | dressing | `stations.js` light per dressing (the shadow maths is unchanged) |
| Colophon | `world.colophon` (**new, optional**); none → no colophon line | world schema; owner editor later (BACKEND_UPGRADE) |
| Branches in the footer | `world.locations` (exists) | profile decides whether to list them |
| Nav phrasing | profile | `profiles[…].nav` labels (EN + NE, [NR]) |

## 4. Generation and bytes

**New masters: none.** K06 (the tailor's table) is already generated per dressing for the Atelier route. The proposal
only puts it on the home walk for atelier stores.

**Prompt edits** (before generation, which is still blocked, so nothing is lost):
- textile K01a/K01b: a wooden plank folding door with one vertical centre seam replaces the zinc shutter. The opening
  rectangle stays the same, so K01b's registered inpaint stays valid;
- K02–K04 light clause per dressing: concrete "hard skylight edge", textile "skylight diffused through a cotton
  blind, grazing 25°";
- K06 joins the shopping path for atelier stores, so it gets the station-free acceptance row (nothing readable as
  stock).

**Bytes** (BIBLE §6 estimates, KB phone / desktop):

| Set | Streetwear | Traditional (atelier on) | Limit |
|---|---|---|---|
| T0 set before `load` | 292 / 242 (unchanged) | 292 / 242 (the fold reuses P2; no new file) | 450 ✓ |
| First room | 442 / 374 | 292 / 242 (the block after the door is the index, which has no images; P4B and the first rail cut-out move to the index's entry) | 1,500 ✓ |
| Whole walk, with C1 | 1,604 / 1,504 | 1,604 + K06 70 / 52 = **1,674 / 1,556** | 3,000 ✓ |
| Whole walk, plates only | 812 | 882 | 3,000 ✓ |

## 5. Predicted Template Test (kalo-dhaago vs tana-bana)

| Dimension | kalo-dhaago | tana-bana | Differs |
|---|---|---|---|
| Room set | Shutter · Rail · Counter · Roof | + Atelier | yes (data: atelier on) |
| Home section order | B0 B3 B4 B5 B6 B7 B8 | B0 B3 B6 B4 B4a B5 B7 B8 | yes (profile; B6-before-B4 holds even without an atelier) |
| Threshold | roll-up | fold | yes |
| Type pairing | condensed / grotesk | serif / sans | yes (today) |
| Layout recipe mix | rail, cut, index | rail, index, offset-5-7 | yes |
| Camera rail | door → rail-a → rail-a | door → rail-b → rail-a | yes |
| Light quality | hard 0.4 / 15–20° | soft 0.8 / 25° | yes, but see risk 3 |
| Nav placement of the Plan | bar, right | bar, right (phrasing only) | **no** (not counted) |
| Footer composition | rooms → legal | colophon → branches (2) → rooms → legal | yes |

**Predicted: 8 of 9.** Counting only what holds without any optional data and without the contestable light row:
**6 of 9** (section order, threshold, type, layout mix, camera rail, footer). Either way it is ≥ 5.

## 6. Invariants (unchanged)

- The law (CLAUDE.md 1–10).
- 390×780: the garment is ≥ 546 px and the dock is visible at every station. B4a and B6 are cuts, not stations, so they
  never carry a garment.
- First garment to order intent ≤ 12 s. B3 (the door) stays the first station in every profile, so path 0 is
  untouched. The traditional path to the rail is 0.8 screens longer (B6 comes first); path 2 must be re-measured.
- The open/closed truth comes from the clock script, never from hydration. No-JS and reduced motion stay fully
  shoppable: the fold degrades to the same 200 ms cross-fade as the roll-up.

## 7. Frontend changes (built 2026-12-20)

> All seven landed; the Template Test measures 8 of 9 (as predicted in §5). See BUILD_PLAN M5 for what is still
> data-only (formal's 900 ms door hold) or unmeasured (traditional path 2 on the reference phone).

1. `B_SHUTTER.profiles` and `resolveProfile(world)`. `resolveBeats` takes the profile's walk.
   *Unit tests:* each archetype's walk; B4a dropped when the atelier is off.
2. The B4a atelier cut (`cut`, recipe `offset-5-7`, K06 plate, process caption from world data) and the `/atelier`
   route. The footer room appears.
   *e2e:* landings per store; the cut is not a station.
3. `fold` threshold: P2 drawn twice, each half clipped and moved outward by `--rise`; `data-threshold` on the street
   block. *e2e:* 12:00 / 21:00 rests; reduced motion; no-JS.
4. Station light per dressing (`grazing`, `softness`). *Unit:* derived shadows differ; the composite preview shows both.
5. Footer profile (colophon, branches, order). World schema gains optional `colophon`. *Unit + e2e.*
6. Nav labels per profile (EN + NE, native review).
7. `data-recipe` on every block. Update `tests/e2e/template.spec.js` to read `data-threshold`, `data-recipe` and the
   station light, so each dimension is measured directly. Then remove its `test.fail`.

## 8. Risks and open questions

1. **Same-archetype stores are still identical.** Spec §12.6 also asks each store to differ from its archetype in 5 of
   10 ways. Profiles fix archetype vs archetype only. Owner-selectable variants (walk order, rail, colophon) are the
   next step and need owner editors (Q5).
2. **The fold must read on a phone.** Plank doors must split cleanly at the centre seam at 390 px, and at 21:00 the
   closed doors must still read as "a shop, closed". V1 grey animatic first.
3. **"Light quality" may not be visible.** Softness 0.4 vs 0.8 at 390×780 could look the same. If the V2 composites
   can't tell them apart, the light row doesn't count (we are still at 7, or 6 without the atelier).
4. **Index before the rail** could slow traditional shoppers who came for one piece. Mitigation: the door (B3) stays
   first and its dock works at once. S1 test with traditional shoppers.
5. **K06 on the shopping path:** the tailor's table must not read as a workshop for sale or as stock. Acceptance row
   added; test with shoppers.
6. **Open:** does the founder accept *dailo* doors (the word itself needs native review [NR]) as the traditional threshold (one Nepali tell, PROMPTS §1.6)? Is a
   colophon a field the owner wants to fill?

**What the V1 grey animatic must test first:** the fold at 12:00 and 21:00 on the reference phone; tana's walk order
timed (path 2); whether B4a reads as craft, not stock.
