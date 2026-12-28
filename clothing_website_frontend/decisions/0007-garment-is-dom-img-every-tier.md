# 0007: The garment is a DOM `<img>` on every tier

- Status: Accepted (amends 0003)
- Date: 2026-12-20
- Deciders: engineering (from the V0 feasibility review)

## Context
ADR 0003 drew the garment as a `GarmentPlane` inside the WebGL canvas on T1/T2.
The V0 feasibility review (`story/scenarios/CROSS_REVIEW.md`) found:
- At the T1 DPR cap of 1.1, a 546 CSS px garment renders at ≈ 600 device px. On a typical ≈ 2.6 DPR phone that is visibly soft, on the one thing the site exists to show.
- A texture pipeline (sRGB conversion, tone mapping, the night tint pass) is a standing risk to law 4 (garment colour stays real).
- The 390×780 contract test can measure a real element far more reliably than a canvas projection.

## Decision
On every tier, the garment cut-out is a DOM `<img>` positioned over Layer 1 by
station data (anchor, height, light). The canvas (T1/T2) or the plates (T0)
draw only the backdrop and the **shadow** derived from the cut-out alpha.
Runtime light and tints apply to backdrop layers only and can never reach the
garment element. Hotspots and door labels stay DOM as before.

## Consequences
- Full device-pixel sharpness and untouched colour for every garment, on every tier including T0 and no-JS.
- T0, T1 and T2 share one garment layout code path; tier changes affect only the backdrop.
- The engine needs station-to-screen mapping (anchor in vw/vh) shared by the shadow renderer and the DOM layout, so shadow and garment stay registered during scroll.
- Parallax on the garment itself is limited to CSS transforms (cheap, compositor-only).

## Evidence / verification
V1: the Playwright 390×780 test measures the `<img>` box (≥ 554 px, hook at y ≥ 44); visual check of shadow and garment registration during a flick on the reference device.
