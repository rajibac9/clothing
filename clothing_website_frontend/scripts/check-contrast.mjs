/**
 * Gate: token contrast for every fixture world.
 * ink on ground ≥ 7:1 (body text), stone on ground ≥ 3:1 (decorative labels).
 * Prints the table so reviewers see the margins, not just pass/fail.
 */

import { CONTRAST_MIN, contrastRatio } from "../src/lib/contrast.js";
import { FIXTURE_WORLDS } from "../src/worlds/index.js";
import { report } from "./lib/files.mjs";

const HEX = /^#[0-9a-f]{6}$/i;

/** @type {string[]} */
const problems = [];

for (const [host, raw] of Object.entries(FIXTURE_WORLDS)) {
  const tokens = /** @type {any} */ (raw)?.tokens ?? {};
  if (![tokens.ground, tokens.ink, tokens.stone].every((v) => HEX.test(v))) {
    problems.push(`${host}: tokens are not all #rrggbb (see check-worlds)`);
    continue;
  }
  const ink = contrastRatio(tokens.ink, tokens.ground);
  const stone = contrastRatio(tokens.stone, tokens.ground);
  console.log(`  ${host.padEnd(24)} ink ${ink.toFixed(2)}:1   stone ${stone.toFixed(2)}:1`);
  if (ink < CONTRAST_MIN.ink) problems.push(`${host}: ink on ground ${ink.toFixed(2)}:1 < ${CONTRAST_MIN.ink}:1`);
  if (stone < CONTRAST_MIN.stone) problems.push(`${host}: stone on ground ${stone.toFixed(2)}:1 < ${CONTRAST_MIN.stone}:1`);
}

report("contrast", problems, `${Object.keys(FIXTURE_WORLDS).length} world(s) meet ink ≥ ${CONTRAST_MIN.ink}:1, stone ≥ ${CONTRAST_MIN.stone}:1`);
