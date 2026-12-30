/**
 * Gate: forbidden visual patterns (law 2, 3, 4) and public secrets.
 *
 * CSS: no gradients, backdrop-filter, text-shadow, filter, mix-blend-mode,
 * bounce/marquee animations, and no colour literals (hex, rgb, hsl, named)
 * outside print.css: every colour comes from the four tokens. box-shadow may
 * only be `var(--contact-shadow)` or `none`.
 * JS: no gradient/blur/text-shadow in inline styles, no NEXT_PUBLIC_ secrets.
 */

import { read, report, walk } from "./lib/files.mjs";

/** Files allowed to set colour literals, and why. */
const COLOUR_LITERAL_ALLOW = new Set([
  "src/styles/print.css", // paper is white and ink is black, whatever the store
]);

/**
 * The Studio design (ADR 0021) relaxes law 3 for its own files: soft
 * gradients, glass (backdrop-filter), soft shadows and rounded corners.
 * Law 2 (colour literals) and law 4 (filter, blend modes) still apply.
 */
const LAW3_RELAXED = (/** @type {string} */ file) => file.replace(/\\/g, "/").startsWith("src/sections/studio/");
/** The Rack (ADR 0022, 0024) may use two gradients, both light: the pool of daylight on its wall and the round of its steel bar.
 * The table (ADR 0030) has one, the round of its steel hoop, and is an ellipse: a circle seen from the front, not a rounded corner.
 * The shoe wheel (ADR 0031) has two: the soft shadow behind a shoe and the round of its ridged wheel.
 * The line of people (ADR 0042) has one: the haze at the feet of its hills. */
const GRADIENT_ALLOW = new Set(["src/sections/rack/Rail.module.css", "src/sections/rack/Disc.module.css", "src/sections/rack/ShoeFloor.module.css", "src/sections/rack/Orbit.module.css", "src/sections/rack/Looks.module.css"]);
const ROUND_ALLOW = new Set(["src/sections/rack/Disc.module.css", "src/sections/rack/ShoeFloor.module.css", "src/sections/rack/Orbit.module.css"]);
const RELAXED_WHY = new Set(["gradient (law 3)", "backdrop-filter / glass blur (law 3)", "box-shadow other than var(--contact-shadow)", "border-radius above 2px (DESIGN_SYSTEM §3)"]);

const CSS_RULES = [
  { re: /(?:linear|radial|conic|repeating-linear|repeating-radial)-gradient\s*\(/i, why: "gradient (law 3)" },
  { re: /backdrop-filter\s*:/i, why: "backdrop-filter / glass blur (law 3)" },
  { re: /text-shadow\s*:/i, why: "text-shadow (law 3)" },
  { re: /(?<![-\w])filter\s*:(?!\s*none\b)/i, why: "filter (law 4: images are never filtered)" },
  { re: /mix-blend-mode\s*:(?!\s*normal\b)/i, why: "mix-blend-mode (law 4)" },
  { re: /@keyframes\s+[\w-]*(bounce|marquee|confetti|glow|pulse)/i, why: "banned motion (bounce/marquee/confetti/glow)" },
  { re: /box-shadow\s*:(?!\s*(?:var\(--contact-shadow\)|none)\s*[;}!])/i, why: "box-shadow other than var(--contact-shadow)" },
  { re: /\b(gold|goldenrod)\b/i, why: "gold (law 3)" },
  { re: /border-radius\s*:(?!\s*(?:0|0px|1px|2px|var\(--radius\))\s*[;}!])/i, why: "border-radius above 2px (DESIGN_SYSTEM §3)" },
];

const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(|:\s*(?:white|black|red|blue|green|gray|grey)\s*[;!}]/i;

const JS_RULES = [
  { re: /gradient\s*\(/i, why: "gradient (law 3)" },
  { re: /\b(backdropFilter|textShadow)\s*:/, why: "backdrop-filter / text-shadow in inline style (law 3)" },
  { re: /NEXT_PUBLIC_\w*(SECRET|PASSWORD|TOKEN|PRIVATE|_KEY)\b/, why: "secret exposed via NEXT_PUBLIC_" },
];

/** @type {string[]} */
const problems = [];

/** Strip /* *\/ comments but keep line numbers. @param {string} css */
const stripCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));

for (const file of walk("src", [".css"])) {
  const lines = stripCssComments(read(file)).split("\n");
  lines.forEach((line, i) => {
    for (const { re, why } of CSS_RULES) {
      if (LAW3_RELAXED(file) && RELAXED_WHY.has(why)) continue;
      if (GRADIENT_ALLOW.has(file.replace(/\\/g, "/")) && why === "gradient (law 3)") continue;
      if (ROUND_ALLOW.has(file.replace(/\\/g, "/")) && why.startsWith("border-radius") && /border-radius:\s*(?:50%|99px)/.test(line)) continue;
      if (re.test(line)) problems.push(`${file}:${i + 1}  ${why}`);
    }
    // The four token values are injected at runtime, never written in CSS.
    if (!COLOUR_LITERAL_ALLOW.has(file) && COLOUR_LITERAL.test(line)) {
      problems.push(`${file}:${i + 1}  colour literal (law 2: use the four tokens / color-mix)`);
    }
  });
}

for (const file of walk("src", [".js", ".jsx", ".mjs"])) {
  read(file)
    .split("\n")
    .forEach((line, i) => {
      for (const { re, why } of JS_RULES) if (re.test(line)) problems.push(`${file}:${i + 1}  ${why}`);
    });
}

// @property is page-wide: a name registered as a number breaks every other file that keeps a length in it (ADR 0031).
/** @type {Map<string, string>} name → the file that registers it */
const typed = new Map();
for (const file of walk("src", [".css"])) for (const [, name] of read(file).matchAll(/@property (--[\w-]+)/g)) {
  if (typed.has(name)) problems.push(`${file}  ${name} is already registered in ${typed.get(name)}`);
  typed.set(name, file);
}
for (const file of walk("src", [".css", ".jsx"])) {
  const text = stripCssComments(read(file));
  for (const [name, home] of typed) {
    if (file === home || text.includes(/** @type {string} */ (home.split("/").at(-1)))) continue;
    if (new RegExp(`(?<![\\w-])${name}"?\\s*:`).test(text)) problems.push(`${file}  sets ${name}, which ${home} registers with @property for the whole page: rename one`);
  }
}

report("forbid", problems, "no forbidden patterns in src/");
