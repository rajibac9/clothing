# server-only

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable / pinned: **0.0.1** (released 2022-09-03). Latest. Source: npm registry
- Licence: MIT
- Size: 0 bytes at runtime. It is a marker module that makes the build fail if a client component imports it.
- Peer requirements: none.
- Breaking changes: none. It has never changed; it is published by the React team and recommended by the Next docs.
- Maintenance: no releases since 2022. That's expected for a package whose whole job is to throw on import in the wrong environment.
- Why we need it: `src/lib/api-server.js` holds the backend driver and, from M1, the ERP service-account credential. One import line turns "a client component imported the data layer" into a build error instead of a leaked secret.
- Decision: **adopt**
