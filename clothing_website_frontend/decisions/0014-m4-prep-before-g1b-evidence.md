# 0014: M4 prep may start before G1b's device and shopper evidence; generation may not

- Status: Accepted
- Date: 2026-12-20
- Deciders: founder ("M4 prep only"), engineering

## Context
M3 is built and its automated evidence is green (reports/visual/V1.md).
G1b is still red on items no code can close: timings on the reference
phone, the 21:00 screen on that phone, the in-app browser `wa.me` hand-off,
and the S1 five-second test with five shoppers. CLAUDE.md does not allow a
later milestone to start while a frontend-owned gate item is red, and
ADR 0012 only exempts backend (🔒) items. M4 also needs the founder's Bible
approval (story/APPROVALS.md, still empty) and the Q2 tool and licence
decision.

## Decision
- **Allowed now ("M4 prep"):** work that spends nothing on generation and
  produces no scroll-story asset. That is the Q2 research note
  (`research/generation/`), the composite preview tooling, and shared
  placement maths. Tooling is tested only on placeholder plates and
  synthetic shapes, which are never shown on a site.
- **Still blocked:** any generation run, any keyframe, plate or clip, and any
  spend. These need all of: G1b passed (S1 ≥ 4, every path ≤ 12 s on the
  device, the evening screen reads as open for orders), a Bible row in
  story/APPROVALS.md, and a Q2 decision recorded in `research/generation/`.
- If S1 fails, B0 is redesigned on paper first (BUILD_PLAN M3 exit), and the
  prep tooling still applies.

## Consequences
- Tooling is ready the day approvals land, so the founder reviews composites
  sooner.
- Risk: building tools for a first screen that shoppers may reject. This is
  low, because the tools work per station and don't depend on B0.

## Evidence / verification
BUILD_PLAN M4 marks each prep item; generation items stay unchecked until the
three conditions above are met.
