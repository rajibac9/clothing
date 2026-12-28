/**
 * Sample media, step 1 (ADR 0018): search Pixabay for real photos (or
 * videos) of real clothes per category and write candidates for review.
 * Nothing is downloaded at full size here; step 2 (sheet.mjs) draws contact
 * sheets from the thumbnails, and only picks a person has looked at are
 * downloaded and copied into public/.
 *
 * Law 7: Pixabay also hosts AI-generated images. Anything tagged as AI is
 * dropped here, illustrations and animations are excluded by type, and the
 * contact-sheet review is the final check. Nothing generated ships.
 *
 * Needs PIXABAY_API_KEY in .env.local (server-only, never NEXT_PUBLIC_, never
 * committed). Pixabay allows 100 requests a minute; this makes one per
 * category, one at a time.
 *
 *   node --env-file=.env.local scripts/samples/pixabay.mjs <outDir> [--videos] [--only=slug,slug]
 *
 * Categories and queries are data: scripts/samples/categories.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const KEY = process.env.PIXABAY_API_KEY;
const outDir = process.argv[2];
const videos = process.argv.includes("--videos");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
if (!KEY || !outDir) {
  console.error("usage: node --env-file=.env.local scripts/samples/pixabay.mjs <outDir> [--videos] [--only=a,b]  (PIXABAY_API_KEY must be set)");
  process.exit(2);
}

/** Tags that mark generated content (law 7). */
export const AI_TAG = /\b(ai|a\.i\.|ai[- ]generated|generated|generative|midjourney|stable diffusion|dall-?e|render|3d)\b/i;

/** @type {{ slug: string, label: string, store: string, query: string, videoQuery?: string }[]} */
const cats = JSON.parse(readFileSync(new URL("./categories.json", import.meta.url), "utf8"));
mkdirSync(outDir, { recursive: true });

/** @type {Record<string, unknown[]>} */
const out = {};
for (const c of cats.filter((c) => !only || only.includes(c.slug))) {
  const url = new URL(videos ? "https://pixabay.com/api/videos/" : "https://pixabay.com/api/");
  url.searchParams.set("key", KEY);
  url.searchParams.set("q", (videos ? (c.videoQuery ?? c.query) : c.query).slice(0, 100));
  url.searchParams.set("per_page", "20");
  url.searchParams.set("safesearch", "true");
  if (videos) url.searchParams.set("video_type", "film");
  else {
    url.searchParams.set("image_type", "photo");
    url.searchParams.set("orientation", "vertical");
    url.searchParams.set("min_width", "900");
  }
  const res = await fetch(url);
  if (res.status === 429) throw new Error("Pixabay rate limit reached; wait a minute and rerun with --only=");
  if (!res.ok) throw new Error(`${c.slug}: Pixabay ${res.status}`);
  const data = await res.json();
  const hits = (data.hits ?? []).filter((/** @type {any} */ h) => !AI_TAG.test(h.tags ?? ""));
  out[c.slug] = hits.slice(0, 8).map((/** @type {any} */ h) =>
    videos
      ? {
          id: h.id, page: h.pageURL, thumb: h.videos?.tiny?.thumbnail ?? h.videos?.small?.thumbnail, duration: h.duration, tags: h.tags,
          // the smallest file still ≥ 720 px on its short side: enough for a scrubbed frame sequence
          file: ["small", "medium", "large"].map((k) => h.videos?.[k]).find((f) => f?.url && Math.min(f.width, f.height) >= 720) ?? null,
          artist: h.user ?? "", artistUrl: `https://pixabay.com/users/${h.user}-${h.user_id}/`, licence: "Pixabay Content License",
        }
      : {
          id: h.id, page: h.pageURL, thumb: h.webformatURL, src: h.largeImageURL, w: h.imageWidth, h: h.imageHeight, tags: h.tags,
          artist: h.user ?? "", artistUrl: `https://pixabay.com/users/${h.user}-${h.user_id}/`, licence: "Pixabay Content License",
        },
  );
  console.log(`${c.slug}: ${data.totalHits ?? 0} hits → ${out[c.slug].length} candidates (${(data.hits ?? []).length - hits.length} dropped as AI-tagged)`);
  await new Promise((r) => setTimeout(r, 800));
}
writeFileSync(join(outDir, videos ? "candidates-videos.json" : "candidates.json"), JSON.stringify(out, null, 1));
