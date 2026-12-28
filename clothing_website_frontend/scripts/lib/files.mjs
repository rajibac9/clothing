/** Shared helpers for gate scripts. */

import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Repo root (one level above scripts/). */
export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/**
 * Recursively list files under `dir` with one of `exts`.
 * @param {string} dir Path relative to the repo root.
 * @param {string[]} exts e.g. [".css", ".jsx"]
 * @returns {string[]} Repo-relative POSIX paths.
 */
export function walk(dir, exts) {
  /** @type {string[]} */
  const out = [];
  /** @param {string} abs */
  const visit = (abs) => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const path = join(abs, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (exts.includes(extname(entry.name))) out.push(relative(ROOT, path).split(sep).join("/"));
    }
  };
  try {
    visit(join(ROOT, dir));
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
  }
  return out.sort();
}

/**
 * @param {string} path Repo-relative.
 * @returns {string}
 */
export function read(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

/**
 * Print findings and set the exit code.
 * @param {string} gate
 * @param {string[]} problems
 * @param {string} okMessage
 */
export function report(gate, problems, okMessage) {
  if (problems.length) {
    console.error(`✗ ${gate}: ${problems.length} problem(s)`);
    for (const p of problems) console.error(`  ${p}`);
    process.exitCode = 1;
  } else {
    console.log(`✓ ${gate}: ${okMessage}`);
  }
}
