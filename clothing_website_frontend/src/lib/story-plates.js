/**
 * Real plates for a story and dressing (server-only): reads the manifest
 * scripts/make-plates.mjs wrote into public/assets/story/<story>/<dressing>/ (the proxy serves /assets/* as static files) and
 * returns per-plate sources. No manifest (today) or a bad one → {} and the
 * page draws the placeholders. Swapping placeholders for real plates is
 * config only: run make-plates, deploy.
 */

import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { plateSources } from "../worlds/stories/plate-manifest.js";

/**
 * @param {string} story e.g. "b-shutter"
 * @param {string} dressing e.g. "concrete"
 * @param {string[]} plateIds plates the story knows
 * @returns {Promise<Record<string, import("../worlds/stories/plate-manifest.js").PlateSrc>>}
 */
export async function getPlateSources(story, dressing, plateIds) {
  "use cache";
  cacheLife("max"); // public/ only changes with a deploy
  if (!/^[a-z0-9-]+$/.test(story) || !/^[a-z0-9-]+$/.test(dressing)) return {};
  try {
    const text = await readFile(join(process.cwd(), "public", "assets", "story", story, dressing, "manifest.json"), "utf8");
    return plateSources(JSON.parse(text), { story, dressing, plateIds });
  } catch {
    return {};
  }
}
