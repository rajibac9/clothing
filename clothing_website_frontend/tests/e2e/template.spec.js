// Template Test (DESIGN_SYSTEM §9; MASTER_PROMPT: two stores of different
// archetypes differ in at least five structural ways). The two fixture
// stores, concrete streetwear (closet-nepal, :3130) and textile traditional
// (tana-bana, :3131), are measured on their rendered home pages across the
// nine dimensions §9 names. Palette alone never counts. Each dimension is
// read from what the page declares and renders: data-recipe on every block,
// data-threshold on the street, data-light on every station (BIBLE §10).
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const STORES = { "closet-nepal": "http://localhost:3130/", "tana-bana": "http://localhost:3131/" };

/** Runs in the page: one value per DESIGN_SYSTEM §9 dimension. */
function signature() {
  const $$ = (/** @type {string} */ s) => [...document.querySelectorAll(s)];
  const font = (/** @type {string} */ s) => {
    const el = document.querySelector(s);
    return el ? getComputedStyle(el).fontFamily.split(",")[0].trim() : "";
  };
  const blocks = /** @type {HTMLElement[]} */ ($$("[data-block]"));
  const nav = document.querySelector('header nav[aria-label="Shop"]');
  return {
    "room set": $$('footer nav[aria-label="Rooms"] a')
      .map((a) => (a.getAttribute("href") ?? "").split("/")[1] || "home")
      .join(" · "),
    "home section order": blocks.map((b) => b.dataset.beat).join(" → "),
    "threshold type": blocks[0]?.dataset.threshold
      ? `${blocks[0].dataset.threshold} (${blocks[0].querySelector('[data-plate="P2"]')?.getAttribute("data-motion") ?? "no plate"})`
      : "none",
    "type pairing": `${font("#cover")} / ${font("body")}`,
    "layout recipe mix": [...new Set(blocks.map((b) => b.dataset.recipe ?? "?"))].join(" "),
    "camera rail": blocks
      .filter((b) => b.dataset.station)
      .map((b) => b.dataset.station)
      .join(" → "),
    "light quality": [...new Set($$("section[data-light]").map((s) => s.getAttribute("data-light")))].join(" · "),
    // a collection's slug is content, not structure
    "nav placement of the Plan": nav ? [...nav.querySelectorAll("a")].map((a) => (a.getAttribute("href") ?? "").replace(/^\/collection\/.+$/, "/collection/…")).join(" ") : "none",
    "footer composition": $$("footer > *")
      .map((el) => `${el.tagName.toLowerCase()}(${el.children.length})`)
      .join(" "),
  };
}

test("two archetypes differ in at least five structural ways", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "measured once, at 1440×900");
  /** @type {Record<string, Record<string, string>>} */
  const sig = {};
  for (const [store, url] of Object.entries(STORES)) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url);
    sig[store] = await page.evaluate(signature);
    sig[store].dressing = await page.evaluate(() => document.documentElement.dataset.dressing ?? "");
    await page.close();
  }
  const a = sig["closet-nepal"];
  const b = sig["tana-bana"];
  const dims = Object.keys(a).filter((k) => k !== "dressing");
  const differs = dims.filter((k) => a[k] !== b[k]);
  const lines = [
    "# Template Test (DESIGN_SYSTEM §9)",
    "",
    "Measured on the rendered home pages at 1440×900 by `tests/e2e/template.spec.js`. Needs ≥ 5 differing dimensions. Structure per archetype: BIBLE §10 (rev 1.2, approved 2026-12-20); detail in `story/scenarios/B-shutter/ARCHETYPES.md`.",
    "",
    "| Dimension | closet-nepal (concrete) | tana-bana (textile) | Differs |",
    "|---|---|---|---|",
    ...dims.map((k) => `| ${k} | ${a[k] || "—"} | ${b[k] || "—"} | ${differs.includes(k) ? "yes" : "no"} |`),
    "",
    `**${differs.length} of ${dims.length} differ** → ${differs.length >= 5 ? "pass" : "fail"}. Dressing: ${a.dressing} vs ${b.dressing} (materials, not one of the nine).`,
    "",
  ];
  mkdirSync("reports/visual", { recursive: true });
  writeFileSync("reports/visual/template-test.md", lines.join("\n"));
  console.log(lines.join("\n"));
  expect(differs.length, `differs in: ${differs.join(", ")}`).toBeGreaterThanOrEqual(5);
});
