# 0006: Two visual scenarios on one engine; choose after the site exists

- Status: Superseded by 0009 (founder: build one, B; keep A on paper)
- Date: 2026-12-20
- Deciders: founder

## Context
The visual story is the highest-risk, highest-reward part of the product, and
the hardest to judge from documents. The founder wants to choose the visual
direction after seeing the whole website working, judged from both sides: the
owner we sell to, and the shopper who buys. The spec planned a second world
only at Phase 6, which lets the engine quietly overfit to the first look.

## Decision
- Develop two opposite scenarios to the same finish: **A: The Gallery** and **B: The Shutter** (`docs/VISUAL_PHASE.md`).
- Both share rooms, routes, commerce and data. The scenario is a world config field (`story`), so switching is config.
- Advance both through the V0–V6 ladder. Each step is cheaper than the next and has kill/fix criteria.
- Agents author (`visual-director`, one per scenario, isolated) and review (`owner-advocate`, `shopper-advocate`, `feasibility-engineer`).
- The founder chooses at V6 with field evidence; the choice is a new ADR.

## Consequences
- Roughly double the generation and review cost of the visual track until V6.
- The engine is proven generic from the first spike: every engine feature must serve both scenarios.
- No generation before V0 passes; no clips before V2 approval. This caps wasted spend.

## Evidence / verification
V0 scorecards in each scenario's `REVIEW.md`; V1–V6 evidence in `reports/visual/`.
