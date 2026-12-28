/**
 * Gate: every fixture world passes validateWorld().
 * Usage: node scripts/check-worlds.mjs [world.json ...]
 * With file arguments, validates those files instead (use it on seed data
 * before putting it into Tenant.settings.fashion_space).
 */

import { readFileSync } from "node:fs";
import { FIXTURE_WORLDS } from "../src/worlds/index.js";
import { validateWorld } from "../src/worlds/schema.js";
import { report } from "./lib/files.mjs";

const args = process.argv.slice(2);

/** @type {[string, unknown][]} */
const worlds = args.length
  ? args.map((file) => {
      try {
        return [file, JSON.parse(readFileSync(file, "utf8"))];
      } catch (error) {
        return [file, { __parseError: /** @type {Error} */ (error).message }];
      }
    })
  : Object.entries(FIXTURE_WORLDS);

/** @type {string[]} */
const problems = [];

for (const [name, raw] of worlds) {
  if (raw && typeof raw === "object" && "__parseError" in raw) {
    problems.push(`${name}: cannot read JSON (${raw.__parseError})`);
    continue;
  }
  const { errors, warnings } = validateWorld(raw);
  for (const e of errors) problems.push(`${name}: ${e}`);
  for (const w of warnings) console.log(`  ! ${name}: ${w}`);
}

report("worlds", problems, `${worlds.length} world(s) valid`);
