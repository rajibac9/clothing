/**
 * Provenance of the demo stores' sample photos (ADR 0018), read from
 * public/assets/samples/CREDITS.json (written by scripts/samples/pick.mjs).
 * Server-only. No file → no credits (a real shop has none).
 */

import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";

/**
 * A film still also names its clip (scripts/samples/clip.mjs; ADR 0019).
 * @typedef {{ file: string, category: string, source: string, page: string, author: string,
 *             authorUrl: string, licence: string, licenceUrl: string, back?: string, backPage?: string,
 *             clip?: { file: string, seconds: number } }} SampleCredit
 */

/**
 * Every sample photo's credit, keyed by file URL (`/assets/samples/<slug>.webp`).
 * @returns {Promise<Record<string, SampleCredit>>}
 */
export async function getSampleCredits() {
  "use cache";
  cacheLife("max"); // public/ only changes with a deploy
  try {
    const text = await readFile(join(process.cwd(), "public", "assets", "samples", "CREDITS.json"), "utf8");
    /** @type {Record<string, SampleCredit>} */
    const out = {};
    for (const c of Object.values(JSON.parse(text).files ?? {})) {
      if (c && typeof c.file === "string" && c.file.startsWith("/assets/samples/")) out[c.file] = c;
    }
    return out;
  } catch {
    return {};
  }
}
