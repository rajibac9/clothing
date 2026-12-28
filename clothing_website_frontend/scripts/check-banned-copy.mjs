/**
 * Gate: banned copy in shopper-facing text (EN + NE).
 *
 * Scans string literals and JSX text in src/**\/*.{js,jsx}, and every string
 * value in src/**\/*.json (fixtures, messages). Identifiers are not scanned,
 * so code like `unlockSecret()` is fine; the words it shows are not.
 */

import { read, report, walk } from "./lib/files.mjs";

const banned = JSON.parse(read("scripts/banned-copy.json"));
/** @type {string[]} */
const phrases = [...banned.en, ...banned.ne.phrases];

const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Word-start match for Latin ("discover" also catches "discovery"); plain substring for Devanagari.
const matchers = phrases.map((p) => ({
  phrase: p,
  re: /[a-z]/i.test(p) ? new RegExp(`\\b${escape(p).replace(/ /g, "\\s+")}`, "i") : new RegExp(escape(p)),
}));

/** @param {string} source @returns {{ text: string, line: number }[]} */
function textsInJs(source) {
  const noComments = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  /** @type {{ text: string, line: number }[]} */
  const out = [];
  const lineAt = (/** @type {number} */ i) => noComments.slice(0, i).split("\n").length;
  for (const m of noComments.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) out.push({ text: m[2], line: lineAt(m.index) });
  // JSX text: after `>` or `}` and up to the next `<` or `{`. Segments with code
  // punctuation are skipped so `=> x.unlock()` is not read as copy.
  for (const m of noComments.matchAll(/[>}]([^<>{}]+)(?=[<{])/g)) {
    if (!/[()=;]/.test(m[1])) out.push({ text: m[1], line: lineAt(m.index) });
  }
  return out;
}

/** @param {unknown} node @param {string} path @returns {{ text: string, line: string }[]} */
function textsInJson(node, path = "$") {
  if (typeof node === "string") return [{ text: node, line: path }];
  if (Array.isArray(node)) return node.flatMap((v, i) => textsInJson(v, `${path}[${i}]`));
  if (node && typeof node === "object") return Object.entries(node).flatMap(([k, v]) => textsInJson(v, `${path}.${k}`));
  return [];
}

/** @type {string[]} */
const problems = [];
const check = (/** @type {string} */ file, /** @type {{ text: string, line: number | string }[]} */ texts) => {
  for (const { text, line } of texts) {
    for (const { phrase, re } of matchers) if (re.test(text)) problems.push(`${file}:${line}  "${phrase}" in "${text.trim().slice(0, 60)}"`);
  }
};

const jsFiles = walk("src", [".js", ".jsx"]);
const jsonFiles = walk("src", [".json"]);
for (const file of jsFiles) check(file, textsInJs(read(file)));
for (const file of jsonFiles) check(file, textsInJson(JSON.parse(read(file))));

if (banned.ne.reviewed !== true) console.log("  ! banned-copy.json: Nepali list not yet reviewed by a native speaker");
report("banned copy", problems, `${jsFiles.length + jsonFiles.length} file(s) clean against ${phrases.length} phrases`);
