/**
 * Sample media, step 2 (ADR 0018): download the candidates' thumbnails
 * (pixabay.mjs output) into <dir>/thumbs and draw labelled contact sheets,
 * so every pick is looked at before it ships. <dir> holds untrusted
 * downloads only; this script lives outside it.
 *
 *   node scripts/samples/sheet.mjs <dir> [--videos]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const UA = "FashionSpaceSamples/0.1 (development script)";
const dir = process.argv[2];
const videos = process.argv.includes("--videos");
const kind = videos ? "videos" : "photos";
/** @type {Record<string, any[]>} */
const all = {};
for (const f of readdirSync(dir).filter((f) => (videos ? /^candidates-videos\.json$/ : /^candidates(-\d+)?\.json$/).test(f))) {
  for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(dir, f), "utf8")))) if (v.length) all[k] = v;
}
writeFileSync(join(dir, `all-${kind}.json`), JSON.stringify(all, null, 1));
mkdirSync(join(dir, "thumbs"), { recursive: true });

const W = 150, H = 200, LABEL = 120, PER_SHEET = 5;
const esc = (/** @type {string} */ s) => s.replace(/[<&>]/g, "");
const cats = Object.keys(all);
for (let s = 0; s < cats.length; s += PER_SHEET) {
  const rows = cats.slice(s, s + PER_SHEET);
  const composites = [];
  for (const [r, cat] of rows.entries()) {
    composites.push({ input: Buffer.from(`<svg width="${LABEL}" height="${H}"><text x="4" y="20" font-size="14" font-family="Arial">${esc(cat)}</text></svg>`), left: 0, top: r * (H + 20) });
    for (const [i, c] of all[cat].entries()) {
      const file = join(dir, "thumbs", `${kind}-${cat}-${i}.jpg`);
      if (!existsSync(file)) {
        for (let a = 0; a < 5; a++) {
          const res = await fetch(c.thumb, { headers: { "User-Agent": UA } });
          if (res.ok) { writeFileSync(file, Buffer.from(await res.arrayBuffer())); break; }
          await new Promise((r) => setTimeout(r, 3000 * (a + 1)));
        }
        await new Promise((r) => setTimeout(r, 300));
      }
      if (!existsSync(file)) continue;
      const img = await sharp(file).resize(W, H, { fit: "cover", position: "top" }).jpeg().toBuffer();
      composites.push({ input: img, left: LABEL + i * (W + 6), top: r * (H + 20) });
      composites.push({ input: Buffer.from(`<svg width="${W}" height="18"><rect width="22" height="18" fill="#000"/><text x="5" y="14" font-size="13" fill="#fff" font-family="Arial">${i}</text></svg>`), left: LABEL + i * (W + 6), top: r * (H + 20) });
    }
  }
  const out = join(dir, `sheet-${kind}-${s / PER_SHEET}.jpg`);
  await sharp({ create: { width: LABEL + 8 * (W + 6), height: rows.length * (H + 20), channels: 3, background: "#fff" } })
    .composite(composites).jpeg({ quality: 80 }).toFile(out);
  console.log(out, rows.join(", "));
}
