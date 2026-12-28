/**
 * Sample media, step 3b (ADR 0018, ADR 0019): turn reviewed Pixabay films
 * (scripts/samples/clips.json) into short on-model clips for the demo stores.
 * For each clip: look up the film by id, download its 1920×1080 file into
 * <tmpDir> (untrusted), cut a 5 s, 720×1080 (2:3), silent H.264 MP4 with
 * ffmpeg (crop and compression only, no filters: law 4), take the last frame
 * from the source as the piece's still (re-encoded by sharp to WebP), and
 * add both, with provenance, to public/assets/samples/CREDITS.json.
 *
 * Needs ffmpeg on PATH and PIXABAY_API_KEY in .env.local.
 *
 *   node --env-file=.env.local scripts/samples/clip.mjs <tmpDir> [--only=slug]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

export const CLIP = Object.freeze({ seconds: 5, w: 720, h: 1080, fps: 25 });

const KEY = process.env.PIXABAY_API_KEY;
const tmp = process.argv[2];
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
if (!KEY || !tmp) {
  console.error("usage: node --env-file=.env.local scripts/samples/clip.mjs <tmpDir> [--only=slug]  (PIXABAY_API_KEY must be set)");
  process.exit(2);
}
mkdirSync(tmp, { recursive: true });

const OUT = new URL("../../public/assets/samples/", import.meta.url);
const creditsFile = new URL("CREDITS.json", OUT);
const credits = JSON.parse(readFileSync(creditsFile, "utf8"));
/** @type {{ clips: { slug: string, id: number, category: string, store: string, start: number, cropX: number, crf: number }[] }} */
const spec = JSON.parse(readFileSync(new URL("./clips.json", import.meta.url), "utf8"));
const today = new Date().toISOString().slice(0, 10);
const ff = (/** @type {string[]} */ args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

for (const c of spec.clips.filter((c) => !only || only.includes(c.slug))) {
  const u = new URL("https://pixabay.com/api/videos/");
  u.searchParams.set("key", KEY);
  u.searchParams.set("id", String(c.id));
  const hit = (await (await fetch(u)).json()).hits?.[0];
  if (!hit) throw new Error(`${c.slug}: film ${c.id} not found`);
  if (/\b(ai|generated|render|3d)\b/i.test(hit.tags ?? "") || hit.type !== "film") throw new Error(`${c.slug}: not a plain film`);
  const file = hit.videos?.large;
  if (!file?.url || file.width < 1920) throw new Error(`${c.slug}: no 1920 px file`);

  const raw = join(tmp, `${c.id}.mp4`);
  if (!existsSync(raw)) writeFileSync(raw, Buffer.from(await (await fetch(file.url)).arrayBuffer()));
  const scale = file.width === 1920 ? "" : `scale=-2:1080,`; // 4K sources come down to 1080 first
  const crop = `${scale}crop=${CLIP.w}:${CLIP.h}:${c.cropX}:0`;

  const mp4 = new URL(`${c.slug}.mp4`, OUT);
  ff(["-ss", String(c.start), "-t", String(CLIP.seconds), "-i", raw, "-vf", `${crop},fps=${CLIP.fps}`, "-an",
    "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", String(c.crf), "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", "-map_metadata", "-1", mp4.pathname.replace(/^\/([A-Za-z]:)/, "$1")]);

  // the still: the clip's last frame, taken from the full-quality source
  const png = join(tmp, `${c.slug}-still.png`);
  ff(["-ss", String(c.start + CLIP.seconds - 1 / CLIP.fps), "-i", raw, "-frames:v", "1", "-vf", crop, png]);
  const { data, info } = await sharp(png).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  writeFileSync(new URL(`${c.slug}.webp`, OUT), data);

  credits.files[c.slug] = {
    file: `/assets/samples/${c.slug}.webp`, w: info.width, h: info.height, bytes: data.length,
    clip: { file: `/assets/samples/${c.slug}.mp4`, w: CLIP.w, h: CLIP.h, seconds: CLIP.seconds, bytes: statSync(mp4).size },
    category: c.category, store: c.store, source: "Pixabay", id: c.id, page: hit.pageURL,
    author: hit.user ?? "", authorUrl: `https://pixabay.com/users/${hit.user}-${hit.user_id}/`, licence: "Pixabay Content License",
    licenceUrl: "https://pixabay.com/service/license-summary/", tags: hit.tags, downloaded: today,
  };
  console.log(`${c.slug}: clip ${Math.round(statSync(mp4).size / 1024)} KB, still ${info.width}×${info.height} ${Math.round(data.length / 1024)} KB`);
  await new Promise((r) => setTimeout(r, 800));
}
credits.note = "Demo-store samples only (ADR 0018). Real clothes, real photographs and films, nothing generated.";
writeFileSync(creditsFile, `${JSON.stringify(credits, null, 2)}\n`);
