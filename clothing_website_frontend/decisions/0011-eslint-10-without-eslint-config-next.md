# 0011: ESLint 10 without eslint-config-next; accessibility checked by axe

- Status: Accepted
- Date: 2026-12-20
- Deciders: engineering

## Context
`eslint-config-next@16.5.3` bundles eslint-plugin-react, jsx-a11y and import,
which support only ESLint ≤ 9. Installing it pulled eslint 9.39.5, which npm
now marks "no longer supported". Law 10 requires maintained, pinned
dependencies.

## Decision
Use eslint **10.17.0** with a hand-composed flat config (`eslint.config.mjs`):
- `@next/eslint-plugin-next` core-web-vitals rules;
- `eslint-plugin-react-hooks` recommended-latest;
- `globals` for browser and node;
- our own rules: `no-restricted-imports` for law 6 (three/GSAP only in
  `src/scenes/`, engine only via `@/scenes/index.js`), `eqeqeq` (with `== null`
  allowed), `no-var`, `prefer-const`.

jsx-a11y is dropped. Accessibility is checked where it can actually be
measured: axe via `@axe-core/playwright` on rendered pages (from M2), plus the
manual checks in WORKFLOW's definition of done.

## Consequences
- Supported toolchain; no eslint 9 in the tree.
- We lose static a11y hints in the editor (e.g. a missing `alt`). Axe catches
  them later, at e2e time. Reviewers should watch for this until M2's axe suite exists.
- When eslint-config-next supports ESLint 10, re-evaluate. Adopting it would
  supersede this ADR.

## Evidence / verification
2026-12-20: `npx eslint .` is clean on M0. A planted `import * as THREE from "three"`
and `import … from "@/scenes/engine/store.js"` in `src/app/` both errored
with the law-6 messages.
