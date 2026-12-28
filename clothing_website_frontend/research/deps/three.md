# three

- Checked on: 2026-12-21 (by engineering, `npm view three`)
- Latest stable: 0.187.0 (released 2026-10-30). Source: https://www.npmjs.com/package/three, https://github.com/mrdoob/three.js/releases
- Pinned: 0.187.0 (exact, no caret)
- Licence: MIT
- Size: the package is 21 MB unpacked (examples, sources), but only what we import ships. Measured in our 3D chunk after the
  build: see "Measured" below. Lands in: **3D chunk** only (dynamic `import()` after the page is interactive), never pre-3D.
- Peer requirements: none. We use three directly, **not** `@react-three/fiber`/`drei`: one dependency instead of three,
  no second React reconciler, and the scene is a small imperative module behind `src/scenes/` (law 6).
- Breaking changes since the version the specs assume: the specs name no version. WebGLRenderer is the target
  (WebGPU is not needed for one room and would cut older Android phones).
- Maintenance: releases roughly monthly (0.185.1 Jul, 0.186.0 Sep, 0.186.1 Sep, 0.187.0 Oct 2026); the most used 3D
  library on the web.
- Why we need it (and why ~40 lines of our own code would not do): the Gallery (scenario A) is a real-time room: walls,
  arches, plinths, one shadow-casting key light, a camera dolly on scroll. That needs a renderer, PBR-ish materials,
  shadow maps and a camera model. Raw WebGL for that is thousands of lines.
- Decision: **adopt** for the scenario A demo (ADR 0019). Garments never enter the canvas (ADR 0007, law 4): they stay
  DOM `<img>` elements placed over it.

## Measured
Production build, 2026-12-21 (`next build`, Turbopack, named imports from "three" in `src/scenes/gallery/room.js`):
- three + room module chunk: **566.1 KB raw, 140.0 KB gzip** (`gzip -9`), loaded by dynamic `import()` from
  GalleryEngine after hydration. Within the 3D budget (≤ 400 KB gz) with 260 KB to spare.
- Pre-3D JS: `/gallery` 142.2 KB gz (budget ≤ 150); home unchanged at 139.9 KB (the Gallery island has its own entry,
  `src/scenes/gallery/index.js`, so B's pages do not bundle it).
- Types: three ships no `.d.ts`. `@types/three@0.187.0` (MIT, 1.9 MB) was checked and **not adopted**: it pulls in
  `@dimforge/rapier3d-compat`, `@tweenjs/tween.js`, `meshoptimizer` and `fflate` as dependencies. Instead,
  `src/types/three.d.ts` declares the module, and jsconfig sets `maxNodeModuleJsDepth: 0`.
- API notes for 0.187: `PCFSoftShadowMap` is removed (it falls back with a warning), so we use `PCFShadowMap` with
  `shadow.radius`. `NeutralToneMapping` is used so token colours stay close to their CSS values.
