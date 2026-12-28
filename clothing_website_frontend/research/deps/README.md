# Dependency research

One file per package, written **before** `npm install`
(protocol: [docs/WORKFLOW.md](../../docs/WORKFLOW.md#dependency-protocol-before-any-install)).

## Template: `research/deps/<package>.md`

```markdown
# <package>

- Checked on: YYYY-MM-DD (by <name>)
- Latest stable: x.y.z (released YYYY-MM-DD). Source: <registry/changelog link>
- Pinned: x.y.z
- Licence: <SPDX>
- Size: <N> KB gzip. Lands in: pre-3D | 3D chunk | server-only | build-only
- Peer requirements: <react/next/three majors> and whether they match our pins
- Breaking changes since the version the specs assume: <list or "none">
- Maintenance: last publish <date>; open critical issues <n>; notes
- Why we need it (and why ~40 lines of our own code would not do): <one paragraph>
- Decision: adopt | reject | defer
```
