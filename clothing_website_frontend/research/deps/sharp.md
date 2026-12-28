# sharp

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable / pinned: **0.35.6** (released 2026-11-28). Latest. Source: npm registry
- Licence: Apache-2.0 (prebuilt libvips binaries are LGPL-3.0, dynamically linked)
- Size: build/server-only (native). Never in a client bundle.
- Peer requirements: next lists `sharp ^0.35.6` as an optional dependency; we pin the same version so `next/image` and our asset scripts share one binary. Node ≥ 20.9. Match.
- Breaking changes: none that affect us.
- Maintenance: last published 2026-11-28.
- Why we need it: plate/frame tooling (AVIF/WebP encodes at the ADR 0008 sizes, decoded-pixel checks) and `next/image` optimisation in production. Image encoding is not something to hand-roll.
- Status: installed; first used at M3 (placeholder plates).
- Decision: **adopt**
