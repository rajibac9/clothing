/**
 * What search engines and link previews are told (ADR 0025): only facts that
 * are on the page. Pure builders; the pages render them.
 */

import { sized } from "@/ui/img.js";

/** @typedef {import("./contracts.js").PieceDTO} PieceDTO */
/** @typedef {import("@/worlds/schema.js").World} World */

const AVAILABILITY = /** @type {const} */ ({ true: "https://schema.org/InStock", false: "https://schema.org/OutOfStock" });
const DAY = { sun: "Su", mon: "Mo", tue: "Tu", wed: "We", thu: "Th", fri: "Fr", sat: "Sa" };

/** The photo a link preview shows. @param {PieceDTO} piece */
export function shareImage(piece) {
  const img = piece.images[0] ?? piece.cutout;
  return img ? { url: sized(img.url, 1200), alt: img.alt || piece.name } : null;
}

/**
 * JSON-LD Product for a piece page.
 * @param {PieceDTO} piece
 * @param {World} world
 */
export function pieceLd(piece, world) {
  const url = `https://${world.host}/piece/${piece.slug}`;
  const photos = (piece.images.length ? piece.images : piece.cutout ? [piece.cutout] : []).slice(0, 4);
  const inStock = piece.preorder || piece.variants.some((v) => v.status !== "out_of_stock");
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: piece.name,
    description: piece.seo.description ?? piece.notes.plinth ?? undefined,
    image: photos.map((p) => new URL(sized(p.url, 1200), url).href),
    brand: { "@type": "Brand", name: world.brand.name },
    category: piece.collection?.name,
    material: piece.notes.fabric?.composition ?? undefined,
    color: piece.colours.map((c) => c.name).join(", ") || undefined,
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "NPR",
      price: piece.price,
      availability: AVAILABILITY[inStock ? "true" : "false"],
      seller: { "@type": "Organization", name: world.legal?.name ?? world.brand.name },
    },
  };
}

/**
 * JSON-LD ClothingStore, one per shop.
 * @param {World} world
 */
export function shopLd(world) {
  return world.locations.map((loc) => ({
    "@context": "https://schema.org",
    "@type": "ClothingStore",
    name: world.locations.length > 1 ? `${world.brand.name}, ${loc.name}` : world.brand.name,
    url: `https://${world.host}/`,
    telephone: loc.phone ?? world.contact.whatsapp,
    currenciesAccepted: "NPR",
    address: { "@type": "PostalAddress", streetAddress: loc.street, addressLocality: loc.city, addressCountry: "NP" },
    openingHours: Object.entries(world.hours[loc.code]).flatMap(([day, spans]) =>
      /** @type {[string, string][]} */ (spans).map(([a, b]) => `${DAY[/** @type {keyof typeof DAY} */ (day)]} ${a}-${b}`),
    ),
  }));
}

/** @param {string} path */
const escapeXml = (path) => path.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * @param {string} host
 * @param {string[]} paths e.g. ["/", "/piece/boxy-tee"]
 */
export function sitemapXml(host, paths) {
  const urls = paths.map((p) => `  <url><loc>${escapeXml(`https://${host}${p}`)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * A demo store (sample photos) stays out of search results.
 * @param {World} world
 */
export function robotsTxt(world) {
  return world.demo
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /bag\n\nSitemap: https://${world.host}/sitemap.xml\n`;
}

/**
 * The tab icon: the shop's initial, in its own colours.
 * @param {World} world
 */
export function iconSvg(world) {
  const letter = escapeXml([...world.brand.name.trim()][0]?.toUpperCase() ?? "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${world.tokens.ink}"/><text x="32" y="33" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="40" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${world.tokens.ground}">${letter}</text></svg>`;
}
