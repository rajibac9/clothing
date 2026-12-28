# typescript (+ @types/node, @types/react, @types/react-dom)

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable: typescript **7.1.2**; @types/node 26.6.12; @types/react 19.3.4; @types/react-dom 19.3.0. Source: npm registry
- Pinned:
  - typescript **6.0.3** (released 2026-04-16): not latest, on purpose;
  - @types/node **22.20.8** (released 2026-12-10): matches our Node 22 runtime, not latest on purpose;
  - @types/react **19.3.4**; @types/react-dom **19.3.0**.
- Licence: typescript Apache-2.0; @types MIT
- Size: build-only. We write no TypeScript source; tsc only type-checks JS through JSDoc (`checkJs`, `strict`) via `npm run typecheck`.
- Peer requirements: @types/react-dom needs @types/react ^19.3. Match.
- Breaking changes:
  - TS 7 is the native (Go) compiler line. We stay on 6.0.3 (the last JS-hosted major) for checkJs stability until we test 7 against our JSDoc patterns. Revisit at M2.
  - TS 6 deprecates `baseUrl`. We removed it; `paths` resolves relative to jsconfig.json.
- Maintenance: typescript last published 2026-12-17.
- Why we need it: ADR 0001 (JS + JSDoc, type-checked). The checker already caught 4 real `unknown`-narrowing gaps in `validateWorld()` on 2026-12-20.
- Decision: **adopt** at 6.0.3 (TS 7 deferred)
