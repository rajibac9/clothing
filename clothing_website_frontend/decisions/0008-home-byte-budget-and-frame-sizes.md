# 0008: What "home" budgets count, and motion-frame sizes

- Status: **Accepted** on 2026-12-20, under the founder's "go with your view" delegation. Addition: a whole-walk cap on desktop too (below). Founder may revisit.
- Date: 2026-12-20
- Deciders: founder (delegated), engineering

## Context
The V0 feasibility review found two problems (`story/scenarios/CROSS_REVIEW.md`):

1. **"Home scene ≤ 1.5 MB" is ambiguous.** Counting every byte the full scroll walk on `/` could ever fetch, A needs ≈ 5.7 MB on T1 phone and fails by 3.8×; B passes. Counting per room, both pass.
2. **The master prompt's frame sizes don't fit any budget.** "960w mobile" portrait frames are 960×1920 ≈ 1.84 MP ≈ 107 KB each as AVIF and 7.4 MB each once decoded (a ±3 ring = 51.6 MB). "1600w desktop" frames are ≈ 93 KB each.

## Proposed decision
**Budgets**
- **T0 ≤ 450 KB:** everything fetched before `load` without interaction, including the hero cut-out.
- **First room ≤ 1.5 MB** (T1 phone and T2 desktop): everything fetched on `/` before the shopper scrolls past the first station. This is the spec's "home scene".
- **Each later room ≤ 1.5 MB,** loaded progressively (current + next room only; nothing ahead on Save-Data).
- **Whole home walk ≤ 3.0 MB on T1 phone and on T2 desktop.** Nepali shoppers pay for prepaid data, so a full walk must cost less than a short TikTok video. Many desktop visitors are tethered to a phone, so desktop gets the same cap. Scenarios over this cap turn clips into plate pushes.
- **Enhancement bytes:** T2 only, after idle, within the room's remaining headroom, and only with a measured visible gain.

**Frame sizes**
- **Motion (clip) frames:** **540×1080 phone** and **960×600 desktop** (≈ 33 KB each, ≈ 2.3 MB decoded).
- **Hold stills** stay sharper, because the eye rests on them: up to 1080×2160 phone and 1600w desktop, decoded at canvas resolution (≤ 1024 px texture on mobile).
- Supersedes "960w mobile, 1600w desktop" for motion frames in master prompt §7.3 and `docs/SCROLL_STORY.md`.

## Consequences
- Both scenarios fit with honest arithmetic. A must turn C3–C5 into plate pushes on T1 or shorten its walk.
- Motion frames are softer than stills. That is acceptable because motion blurs and garments are never shown mid-motion (stations are holds).
- V4 measures the real KB per frame and the decode time on the reference device. If either is off by > 25%, revisit this ADR.

## Evidence / verification
Arithmetic in `story/scenarios/*/REVIEW.md` (feasibility sections). Device measurement at V4.
