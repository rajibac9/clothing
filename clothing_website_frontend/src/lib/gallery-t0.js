/**
 * The Gallery's baked T0 stills for a store (server-only; ADR 0020). Reads the
 * manifest scripts/gallery-bake.mjs wrote into public/assets/gallery/<host>/.
 * Missing, malformed, or baked with other colours → null, and the Gallery
 * shows its plain stacked page until the bake is rerun.
 */

import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { parseT0 } from "@/scenes/gallery/index.js";

/**
 * @param {import("@/worlds/schema.js").World} world
 * @returns {Promise<import("@/scenes/gallery/t0.js").T0 | null>}
 */
export async function getGalleryT0(world) {
  "use cache";
  cacheLife("max"); // public/ only changes with a deploy
  if (!/^[a-z0-9.-]+$/.test(world.host)) return null;
  try {
    const text = await readFile(join(process.cwd(), "public", "assets", "gallery", world.host, "manifest.json"), "utf8");
    return parseT0(JSON.parse(text), { host: world.host, tokens: world.tokens });
  } catch {
    return null;
  }
}
