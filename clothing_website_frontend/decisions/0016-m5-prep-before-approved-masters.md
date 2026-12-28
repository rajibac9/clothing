# 0016: M5 prep may start before M4's approved masters; real plates may not ship

- Status: Accepted
- Date: 2026-12-20
- Deciders: founder ("M5 prep only"), engineering

## Context
M5 turns approved keyframe masters into real plates and closes T0. M4 has no masters yet. Generation is blocked on
G1b and on a Bible row in `story/APPROVALS.md` (ADR 0014); the tool is chosen (ADR 0015). CLAUDE.md does not allow a
later milestone to start while a frontend-owned gate item is red.

## Decision
- **Allowed now ("M5 prep"):** work that needs no approved still.
  - `scripts/make-plates.mjs`: master → export window → AVIF + WebP → `manifest.json` with real byte counts.
  - `scripts/plate-qa.mjs`: BIBLE §5 caps.
  - Plates load from that manifest, so the swap is config only. With no manifest, or an invalid one, the placeholders
    stay.
  - The BIBLE §7 loading order: priorities, prefetch on station entry, stock on station entry, Save-Data.
  - The Template Test on the two fixture stores.
  - Tooling is tested only on synthetic masters in temp folders. Nothing is written to `public/assets/story/` (plates live under `/assets/` because `src/proxy.js` serves only `/assets/*` as static files).
- **Sizes:**
  - Phone exports are 540×1080, so they decode at about 2.3 MB, in line with the BIBLE §6 memory table and the
    ADR 0008 motion size.
  - Desktop exports are 1600×1000 (the ADR 0008 hold-still width).
  - Each plate's export window is its BIBLE §2 crop, extended down to the plate's authored extent. Only P6 has one: it
    runs to 1.4× the master width so the push never shows a hole.
  - P2 is exported from K01a with everything outside the opening made transparent, then clipped and moved by CSS as
    the placeholder is.
- **Still blocked:** shipping any real plate, real-file budgets, LCP on the reference phone, and closing G2. These
  need approved masters (M4 exit).

## Consequences
- On the day masters are approved, M5 is two commands (`make-plates`, `plate-qa`) and a review, not a build.
- Risk: QA thresholds tuned on synthetic images may need adjusting on real stills. They are data in
  `scripts/lib/plate-qa.mjs` and come straight from BIBLE §5, so any change is visible in review.

## Evidence / verification
BUILD_PLAN M5 marks each prep item. Budget and LCP items stay unchecked until real plates exist.
