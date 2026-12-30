# Template Test (DESIGN_SYSTEM §9)

Measured on the rendered home pages at 1440×900 by `tests/e2e/template.spec.js`. Needs ≥ 5 differing dimensions. Structure per archetype: BIBLE §10 (rev 1.2, approved 2026-12-20); detail in `story/scenarios/B-shutter/ARCHETYPES.md`.

| Dimension | closet-nepal (concrete) | tana-bana (textile) | Differs |
|---|---|---|---|
| room set | home · collection · bag · visit | home · collection · atelier · bag · visit | yes |
| home section order | B0 → B3 → B4 → B5 → B6 → B7 → B8 | B0 → B3 → B6 → B4 → B4a → B5 → B7 → B8 | yes |
| threshold type | roll-up (shutter) | fold (fold) | yes |
| type pairing | "Arial Narrow" / ui-sans-serif | "Times New Roman" / "Times New Roman" | yes |
| layout recipe mix | cut rail index | cut rail index offset-5-7 | yes |
| camera rail | door → rail-a → rail-a | door → rail-b → rail-a | yes |
| light quality | hard 0.4 / 20° · hard 0.4 / 15° | soft 0.8 / 25° | yes |
| nav placement of the Plan | /collection/… /visit /bag | /collection/… /visit /bag | no |
| footer composition | nav(4) section(4) p(1) | p(0) section(2) nav(5) section(4) p(1) | yes |

**8 of 9 differ** → pass. Dressing: concrete vs textile (materials, not one of the nine).
