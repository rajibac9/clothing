#!/usr/bin/env node
/**
 * The two production builds Playwright runs against (playwright.config.mjs):
 *
 * - `.next`: as shipped. closet-nepal's home is the Rack (its fixture
 *   story is "c-rack", ADR 0023), tana-bana's the Shutter.
 * - `.next-shutter`: the same code with DEV_STORY_OVERRIDE=b-shutter, so
 *   scenario B's specs and the Template Test keep running on closet-nepal
 *   (ADR 0020). Home pages are prerendered, so the story is fixed at build.
 *
 *   npm run build:e2e && npm run test:e2e
 */

import { spawnSync } from "node:child_process";

/** @param {Record<string, string>} env @param {string} label */
function build(env, label) {
  console.log(`\n▸ next build (${label})`);
  const r = spawnSync("npx", ["next", "build"], { stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`✗ build:e2e: ${label} build failed`);
    process.exit(r.status ?? 1);
  }
}

build({}, ".next, as shipped");
build({ NEXT_DIST_DIR: ".next-shutter", DEV_STORY_OVERRIDE: "b-shutter" }, ".next-shutter, closet-nepal on the Shutter");
console.log("\n✓ build:e2e: .next and .next-shutter ready");
