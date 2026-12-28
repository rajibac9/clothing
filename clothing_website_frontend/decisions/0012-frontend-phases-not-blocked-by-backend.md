# 0012: Frontend phases are not blocked by backend work

- Status: Accepted
- Date: 2026-12-20
- Deciders: founder (instruction: "don't change the backend; build the frontend in phases"), engineering

## Context
CLAUDE.md said not to start a milestone while the previous gate is red.
M1's gate (G1a) is red only because of a 🔒 backend item: a read-only
service account and seeded data. The founder asked for the backend not to
be touched in this repo and for the frontend to proceed in phases.

## Decision
- Backend needs are collected in one file, [BACKEND_UPGRADE.md](../BACKEND_UPGRADE.md). This repo never edits `../clothing/backend`.
- A gate item marked 🔒 (blocked outside this repo) does not block the next frontend milestone. It stays open in BUILD_PLAN.md and must be closed before that store goes live.
- Frontend milestones run on the `fixtures` driver. The `erp` driver stays covered by its unit tests and the derived fake ERP, so it keeps working.
- Every frontend-owned gate item still blocks as before.

## Consequences
- M2 onward can proceed now.
- Risk: fixture data may drift from real data. Mitigated by the fixtures/erp parity test and by recording real responses as soon as the service account exists.
