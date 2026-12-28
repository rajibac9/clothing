# Workflow

How work gets done in this repo: by you, by the next engineer, or by a
coding agent. Short on purpose. If a rule here gets in the way of the garment
or the sale, raise it; don't route around it.

---

## Authority order

When documents disagree, the higher one wins:

1. `FASHION_SPACE_SPEC.md` §1.3: the law
2. The master prompt: [MASTER_PROMPT.md](MASTER_PROMPT.md) (verbatim), condensed in [../CLAUDE.md](../CLAUDE.md)
3. `CLOTHING_BRAND_WEBSITE_BACKEND_MASTER_SPEC.md`
4. `FASHION_SPACE_SPEC.md` (everything else)
5. `nepal_apparel_os_100m_master_blueprint (1).md`: market facts and intent only
6. Taste

Two overrides above the documents:

- **The live backend code beats any spec's description of it.** Specs describe
  `apps/storefront`; it does not exist yet. See [BACKEND_INTEGRATION.md](BACKEND_INTEGRATION.md).
- **Measurements beat claims.** A budget number changes only with a measurement attached.

The three source documents live one level up (`../`). Do not copy them into
this repo; reference them by section number.

---

## Phases and gates

Do not start a milestone while the previous gate is red. Tasks, tests and
exit conditions per milestone are in [BUILD_PLAN.md](BUILD_PLAN.md).

| Milestone | Gate | Pass condition (evidence in `reports/`) |
|---|---|---|
| M0 Foundation | G0 | App boots; tokens from a world; all automated gates run and pass; deps researched and pinned |
| M1 Data bridge | G1a | Real backend data through `api-server`; `fixtures` and `erp` DTO parity; redaction tests pass |
| M2 A shop that sells | G3-lite | Garment → order intent ≤ 12 s (throttled lab); 390×780 contract; no-JS ordering; axe clean |
| M3 Shutter on placeholders (V1) | G1b | V1 report: S1 ≥ 4, all paths ≤ 12 s on the device, evening first screen, in-app `wa.me` hand-off |
| M4 Keyframes (V2) | founder | Approved masters + composites "placed, not pasted" |
| M5 Real plates (V3) | G2 | Full story in T0 within budgets; LCP on device; Template Test |
| M6 WebGL increment (V4/V5) | G4-3D | No regression; measured gain or stay plates-only (ADR) |
| M7 Checkout | G4 | Quote, OTP, place, COD; idempotent; VAT never double-charged |
| M8 Rooms, secrets, field test | G5–G6 | Secrets additive; NE reviewed; field test scorecards; one real store by data and photos alone |

---

## How a task flows

```
read → search → (research dep?) → (decision?) → build → evidence → self-review → review → merge
```

1. **Read before you write.** Find the relevant spec sections and the existing code. Search before you assume a backend field exists; open the model.
2. **New dependency?** Follow the protocol below *before* `npm install`.
3. **Non-obvious choice?** Write an ADR in `decisions/` (template in `decisions/README.md`). Short is fine.
4. **Build** in the folder the behaviour belongs to ([ARCHITECTURE.md §3](ARCHITECTURE.md#3-repository-layout)). Small modules, one reason to change, JSDoc on every export.
5. **Evidence.** Attach what proves it: screenshots at 390×780 / 768 / 1440 (T0 and T2 where relevant), gate output, Lighthouse or trace numbers. Say what you did *not* verify.
6. **Self-review** against the PR checklist below.
7. **Review.** Someone other than the author approves (or, solo, a second pass the next day plus the checklist). Agents never self-approve.

### When a request would break the law

Say so plainly. Name the rule. Propose the closest lawful alternative. **Wait.**
Do not quietly comply; do not quietly refuse. Log the outcome in `decisions/`
if the founder approves an exception. Exceptions to §1.3 need written founder approval.

---

## Dependency protocol (before any install)

For each package:

1. Look up the latest stable version **live** (registry and changelog), with the date checked.
2. Read breaking changes since the version the specs assume.
3. Check peer requirements (React / Next / Three majors must line up; R3F's major tracks React's).
4. Record gzip size (bundle analyzer) and which chunk it lands in (pre-3D vs 3D).
5. Check maintenance: last publish date, open critical issues, licence.
6. Write `research/deps/<package>.md` from the template in `research/deps/README.md`.
7. Pin the **exact** version in `package.json` (no `^` or `~`). Commit the lockfile.

Candidates the specs name (verify, do not assume): `next`, `react`, `three`,
`@react-three/fiber`, `@react-three/drei`, `gsap`, `lenis`, `detect-gpu`,
`next-intl`, `sharp`, `hls.js`. Prefer no dependency when 40 lines of code do the job
(the spec's own progress store and bag store are examples).

---

## Automated gates

All run in CI. Each also runs locally via `npm run check`.

| Gate | Script | Fails on |
|---|---|---|
| Lint + import boundaries | `eslint` | `three`/R3F/GSAP-scene imports outside `src/scenes/`; server modules in client code |
| Types (JSDoc) | `tsc --noEmit --checkJs` | type errors in JS via JSDoc |
| Forbidden styles | `scripts/forbid.mjs` | gradients, glow, `text-shadow`, `backdrop-filter`, radius > 2px, extra shadows, `filter`/`mix-blend-mode` on product images |
| Contrast | `scripts/check-contrast.mjs` | ink/ground < 7:1, stone/ground < 3:1, for every archetype and fixture world |
| World schema | `scripts/check-worlds.mjs` | `validateWorld()` errors (4 tokens, known rooms/sections/thresholds, forbidden keys) |
| Banned copy | `scripts/check-banned-copy.mjs` | banned phrases in EN/NE messages and fixtures |
| Budget | `scripts/budget.mjs` | pre-3D JS > 150 KB gz, 3D chunk > 400 KB gz, T0 plates > 450 KB |
| Unit | `vitest` | npr, whatsapp, hours (Asia/Kathmandu), bag, validators, driver mappers, redaction |
| E2E | `playwright` | 390×780 Plinth contract; no-JS shopping; WebGL-blocked home; reduced motion; checkout (G4+) |
| A11y | `@axe-core/playwright` | any violation on any route |

(Tool choices above are proposals until their `research/deps/` notes exist.)

---

## Definition of done

A change is done when **all** hold:

- [ ] Gates green; no §1.3 / master-prompt law violation.
- [ ] Works in T0 and with no JS (or documents why the feature is JS-only and what the fallback is).
- [ ] Reduced-motion behaviour defined.
- [ ] Keyboard and screen reader usable; targets ≥ 44px; focus visible.
- [ ] Within budgets on the reference profile (mid-range Android, Slow 4G, 4× CPU).
- [ ] Owner-changeable things are data, not code.
- [ ] Evidence attached; unverified parts stated.
- [ ] ADR written for any non-obvious choice.

Project-level "done" (master prompt §12): garment → order intent in under
12 s on a mid-range Android on slow 4G; two archetypes differ in ≥ 5
structural ways; screen-reader user can shop completely; deleting every
secret leaves the store complete; a new brand launches by config and photos
alone; legal identity, PAN/VAT, e-invoice notice and 7-day refund policy visible.

---

## PR checklist (paste into every PR)

```
- [ ] Garment: one piece per viewport; ≥70% height at 390×780 where it is the subject
- [ ] Buy controls visible without scrolling on the Plinth (390×780 test green)
- [ ] Commerce is DOM; nothing a shopper needs is inside the canvas
- [ ] Garment images untouched (no tint/filter/overlay/vignette)
- [ ] Only the 4 tokens + color-mix derivatives; no gradient/glow/blur/gold
- [ ] No three/R3F/GSAP-scene import outside src/scenes/
- [ ] Prices: NPR, tax-inclusive, INCL. VAT label, decimal strings, never client-summed
- [ ] stock/quote/OTP/orders fetched no-store; cached fetches tagged ${host}:…
- [ ] Copy: EN + NE, no banned phrases, Devanagari rules respected
- [ ] T0 / no-JS / reduced-motion / WebGL-blocked checked
- [ ] a11y: keyboard, SR labels, 44px targets, aria-live where state changes
- [ ] Budgets: numbers pasted from gate output
- [ ] New deps: research/deps note + exact pin
- [ ] Not verified: …
```

---

## Git conventions

- `main` is always releasable. Work on `phase-N/<short-topic>` branches.
- Commit messages: imperative, scoped: `plinth: keep buy dock inside 390×780`.
- One concern per PR. Generated assets (frames, plates) go in separate commits from code.
- Never commit `.env*`, credentials, or the raw backend service password.

---

## Working with coding agents

[../CLAUDE.md](../CLAUDE.md) is the agent brief. Give an agent **one phase task** at a
time, point it at the doc sections it needs, and require the evidence list
back. The spec's agent roster (Art Director, Perf Auditor, A11y Auditor, Copy
Editor…) is used here as **review hats**: before merging, run the PR
checklist once as each hat that the change touches.

For the visual track, four project agents live in `.claude/agents/`
(`visual-director`, `owner-advocate`, `shopper-advocate`, `feasibility-engineer`).
The run order per step is in [VISUAL_PHASE.md §4](VISUAL_PHASE.md#4-the-agents).
Run one director per scenario and never show one director the other's drafts.
