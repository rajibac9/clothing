/**
 * Sample media, step 3 (ADR 0018): download only the reviewed picks, re-encode
 * them (sharp: EXIF orientation applied, metadata stripped, WebP) into
 * public/assets/samples/, and write CREDITS.json with each file's provenance.
 *
 *   node scripts/samples/pick.mjs <candidatesFile> <picks.json>
 *
 * picks.json: { "<category slug>": <candidate index>, ... }, the choices made on
 * the contact sheets. Full-size downloads land next to the candidates file (an
 * untrusted temp folder) before re-encoding.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";

const [candFile, picksFile] = process.argv.slice(2);
if (!candFile || !picksFile) {
  console.error("usage: node scripts/samples/pick.mjs <candidatesFile> <picks.json>");
  process.exit(2);
}
/** @type {Record<string, any[]>} */
const cands = JSON.parse(readFileSync(candFile, "utf8"));
/** @type {Record<string, number>} */
const picks = JSON.parse(readFileSync(picksFile, "utf8"));
/** @type {{ slug: string, label: string, store: string }[]} */
const cats = JSON.parse(readFileSync(new URL("./categories.json", import.meta.url), "utf8"));

const OUT = new URL("../../public/assets/samples/", import.meta.url);
const tmp = join(dirname(candFile), "full");
mkdirSync(OUT, { recursive: true });
mkdirSync(tmp, { recursive: true });

const today = new Date().toISOString().slice(0, 10);
/** @type {Record<string, unknown>} */
const credits = {};
for (const [slug, i] of Object.entries(picks)) {
  const c = cands[slug]?.[i];
  const cat = cats.find((x) => x.slug === slug);
  if (!c || !cat) throw new Error(`${slug}[${i}]: no such candidate or category`);
  const res = await fetch(c.src);
  if (!res.ok) throw new Error(`${slug}: download ${res.status}`);
  const raw = join(tmp, `${slug}.bin`);
  writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  // re-encode: never copy an untrusted file into public/ as-is
  const { data, info } = await sharp(raw).rotate().resize({ height: 1280, width: 1280, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  writeFileSync(new URL(`${slug}.webp`, OUT), data);
  credits[slug] = {
    file: `/assets/samples/${slug}.webp`, w: info.width, h: info.height, bytes: data.length,
    category: cat.label, store: cat.store, source: "Pixabay", id: c.id, page: c.page,
    author: c.artist, authorUrl: c.artistUrl, licence: c.licence, licenceUrl: "https://pixabay.com/service/license-summary/",
    tags: c.tags, downloaded: today,
  };
  console.log(`${slug}: ${info.width}×${info.height}, ${Math.round(data.length / 1024)} KB`);
  await new Promise((r) => setTimeout(r, 300));
}
writeFileSync(new URL("CREDITS.json", OUT), `${JSON.stringify({ note: "Demo-store samples only (ADR 0018). Real clothes, real photographs, nothing generated.", files: credits }, null, 2)}\n`);
console.log(`${Object.keys(credits).length} files → public/assets/samples/`);
