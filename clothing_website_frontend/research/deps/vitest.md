# vitest (+ vite)

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable / pinned: vitest **5.1.2** (released 2026-11-25); vite **8.4.4** (released 2026-12-15). Both latest. Source: npm registry
- Licence: MIT
- Size: build-only.
- Peer requirements: vitest needs vite `^6.4 || ^7 || ^8` and node `^22.12 || ^24 || >=26` (we run 22.19); vite needs node `^20.19 || >=22.12`. Match. vite is pinned explicitly so the peer is exact, not floating.
- Breaking changes: none that affect us. We use only `vitest run`, `vi.useFakeTimers` / `vi.setSystemTime` and the `@` alias in `vitest.config.mjs`.
- Maintenance: vitest last published 2026-12-16.
- Why we need it: unit tests for money, hours (05:45 offset), the inline clock script, world validation, host resolution and copy. 75+ tests run in under 1 s. Next has no built-in unit runner.
- Decision: **adopt**
