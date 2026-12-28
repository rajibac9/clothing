# eslint (+ @next/eslint-plugin-next, eslint-plugin-react-hooks, globals)

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable / pinned (all at latest):
  - eslint **10.17.0** (released 2026-12-11)
  - @next/eslint-plugin-next **16.5.3** (released 2026-12-17)
  - eslint-plugin-react-hooks **7.1.1** (released 2026-04-17, last publish 2026-12-18)
  - globals **17.15.0** (released 2026-12-01)
  - Source: npm registry
- Licence: MIT (all)
- Size: build-only (devDependencies), nothing ships to the browser.
- Peer requirements: eslint needs node `^20.19 || ^22.13 || >=24` (we run 22.19); react-hooks accepts eslint `^10`. Match.
- Breaking changes: the first install pulled `eslint-config-next`, which pins **eslint 9** (now marked "no longer supported" on npm) because its bundled plugins (react, jsx-a11y, import) cap at eslint ^9. We dropped it and compose the flat config ourselves (ADR 0011).
- Maintenance: all published within the last month.
- Why we need it: law 6 is enforced by `no-restricted-imports` (three/GSAP only in `src/scenes/`, engine only through `@/scenes/index.js`), along with the Next core-web-vitals and React hooks rules. Verified on 2026-12-20 by planting a `three` import and a deep `@/scenes/engine/store.js` import in `src/app/`; both errored.
- Decision: **adopt** (without eslint-config-next; see ADR 0011)
