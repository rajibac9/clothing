/**
 * Sample media, step 4 (ADR 0018): merge the demo pieces
 * (scripts/samples/demo-pieces.json) into the fixture catalogues, each with
 * its reviewed sample photo (public/assets/samples/CREDITS.json). A sample
 * that is a film still (scripts/samples/clip.mjs) also gives the piece its
 * 5 s on-model clip (`media.clipUrl`; ADR 0019). The demo
 * collections go first, so the home walk shows photographed pieces; the
 * original fixture collections and pieces stay as they are.
 *
 * Idempotent: earlier demo collections and `demo-` pieces are replaced.
 *
 *   node scripts/samples/build-demo-catalogue.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const spec = JSON.parse(readFileSync(new URL("./demo-pieces.json", import.meta.url), "utf8"));
const credits = JSON.parse(readFileSync(new URL("../../public/assets/samples/CREDITS.json", import.meta.url), "utf8")).files;

/** A rail or table cut-out as a Cutout (contracts.js), or null. @param {any} photo @param {string} alt */
const cutoutOf = (photo, alt) =>
  photo.cutout
    ? { url: photo.file, small: photo.small, shadow: photo.shadow ?? null, back: photo.back ?? null, alt, w: photo.w, h: photo.h, role: "cutout", lightSide: null, hookTipY: photo.store === "table" ? null : 0.05, aspect: photo.w / photo.h }
    : null;

/** A person wearing it, head to toe (scripts/samples/worn.py; ADR 0042), or null. @param {any} photo @param {string} alt */
const wornOf = (photo, alt) => (photo.worn ? { url: photo.file, small: photo.small, alt, w: photo.w, h: photo.h, role: "other" } : null);

/** Raw available quantities, cycled so the demo shows in stock, low and gone. */
const STOCK = [7, 3, 12, 0, 5, 1, 9, 4];

for (const host of Object.keys(spec).filter((k) => !k.startsWith("$"))) {
  const file = new URL(`../../src/lib/backend/fixtures/catalogue/${host}.json`, import.meta.url);
  const cat = JSON.parse(readFileSync(file, "utf8"));
  const demoSlugs = new Set(spec[host].map((/** @type {any} */ c) => c.slug));
  cat.collections = cat.collections.filter((/** @type {any} */ c) => !demoSlugs.has(c.slug));
  cat.pieces = cat.pieces.filter((/** @type {any} */ p) => !p.id.startsWith("demo-"));
  for (const k of Object.keys(cat.stock)) if (k.startsWith("demo-")) delete cat.stock[k];

  let n = 0;
  const collections = [];
  for (const col of spec[host]) {
    for (const p of col.pieces) {
      const photo = credits[`hang/${p.photo}`] ?? credits[`stand/${p.photo}`] ?? credits[`worn/${p.photo}`] ?? credits[p.photo];
      if (!photo) throw new Error(`${host}/${p.slug}: no sample photo "${p.photo}" in CREDITS.json`);
      const [code, colourName, hex] = p.colour;
      const alt = `${p.name} in ${colourName.toLowerCase()} (${photo.clip ? "still from a sample film" : "sample photo"})`;
      const sizes = p.sizes.split(" "); // "One_size" is one label
      const variants = sizes.map((/** @type {string} */ size) => ({
        id: `demo-${p.slug}-${size.toLowerCase()}`,
        sku: `DEMO-${p.slug.toUpperCase()}-${size.toUpperCase()}`.slice(0, 40),
        size,
        colour: code,
        price: p.price,
        compareAt: null,
      }));
      variants.forEach((/** @type {any} */ v, /** @type {number} */ i) => (cat.stock[v.id] = p.stock ? p.stock[i] : STOCK[n++ % STOCK.length]));
      cat.pieces.push({
        id: `demo-${p.slug}`,
        slug: p.slug,
        name: p.name,
        nameNe: null,
        collection: { slug: col.slug, name: col.name },
        price: p.price,
        compareAt: null,
        taxInclusive: true,
        images: [
          {
            url: photo.file,
            alt,
            w: photo.w,
            h: photo.h,
            role: "front",
            caption: `${photo.clip ? "Sample film" : "Sample photo"}: ${photo.author} / ${photo.source}`,
          },
        ],
        cutout: cutoutOf(photo, alt),
        ...(photo.worn ? { worn: wornOf(photo, alt) } : {}),
        details: [],
        sizes: sizes.map((/** @type {string} */ s) => ({ code: s, label: s.replace("_", " ") })),
        colours: [{ code, name: colourName, hex }],
        variants,
        preorder: false,
        notes: {
          plinth: p.plinth,
          care: "Follow the care label.",
          fabric: { composition: p.composition, gsm: null, origin: null },
          fit: { profile: p.fit, modelNote: null, sizeTipOut: null, chart: null },
        },
        media: { turntableUrl: null, reelHlsUrl: null, clipUrl: photo.clip?.file ?? null },
        seo: { title: null, description: null, keywordsNe: [] },
      });
    }
    collections.push({ slug: col.slug, name: col.name, nameNe: null, description: col.description, pieces: col.pieces.map((/** @type {any} */ p) => p.slug) });
  }
  // sample photos lent to the store's own fixture pieces, where one shows that piece's colour
  for (const [slug, key] of Object.entries(spec.$hang?.[host] ?? {})) {
    const p = cat.pieces.find((/** @type {any} */ x) => x.slug === slug);
    const photo = credits[`hang/${key}`];
    if (!p || !photo) throw new Error(`${host}/${slug}: no such piece or sample "${key}"`);
    const alt = `${p.name} in ${p.colours[0].name} (sample photo)`;
    p.images = [{ url: photo.file, alt, w: photo.w, h: photo.h, role: "front", caption: `Sample photo: ${photo.author} / ${photo.source}` }];
    p.cutout = cutoutOf(photo, alt);
  }
  cat.collections = [...collections, ...cat.collections];
  writeFileSync(file, `${JSON.stringify(cat, null, 2)}\n`);
  console.log(`${host}: ${collections.length} demo collections; collections now ${cat.collections.map((/** @type {any} */ c) => c.slug).join(", ")}`);
}
