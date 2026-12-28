# 0002: Plain CSS with tokens, no Tailwind

- Status: Proposed
- Date: 2026-12-20
- Deciders: engineering (founder may override)

## Context
The blueprint uses Tailwind. The spec keeps Tailwind implicitly but then
needs a lint rule to ban half its utilities (`bg-gradient-*`, `shadow-*`,
`rounded-lg+`, `animate-*`). The design system has four colours, two radii,
one shadow and a fixed layout vocabulary. That is a small, closed set.
The pre-3D JS budget is 150 KB gz, and CSS weight counts toward LCP on 4G.

## Decision
Global CSS for tokens, grid, base and print; CSS Modules for components and
layout recipes. No utility framework. Tokens are the only colour source, and
the forbid script scans all CSS.

## Consequences
- The forbidden list is shorter and easier to enforce; there is no way to reach for a gradient utility.
- Layout recipes (`rail`, `offset-5-7`, …) become named, reviewable modules.
- Engineers used to Tailwind write a little more CSS.

## Evidence / verification
Compare CSS bytes on the Plinth page at G3. Revisit only with a measured reason.
