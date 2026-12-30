/**
 * What search engines and link previews are told (ADR 0025): only facts that
 * are on the page. Pure builders; the pages render them.
 */

import { sized } from "@/ui/img.js";

/** @typedef {import("./contracts.js").PieceDTO} PieceDTO */
/** @typedef {import("@/worlds/schema.js").World} World */

const AVAILABILITY = /** @type {const} */ ({ true: "https://schema.org/InStock", false: "https://schema.org/OutOfStock" });
const DAY = { sun: "Su", mon: "Mo", tue: "Tu", wed: "We", thu: "Th", fri: "Fr", sat: "Sa" };

/** What the page's delivery table says. @param {World} world */
function shippingLd(world) {
  return (world.delivery?.zones ?? []).map((z) => {
    const [from, to = from] = (/day/i.test(z.eta) ? z.eta.match(/\d+/g) : null) ?? [];
    return {
      "@type": "OfferShippingDetails",
      shippingLabel: z.label,
      // where the area decides the price there is no one price to state
      shippingRate: z.byArea ? undefined : { "@type": "MonetaryAmount", value: z.fee, currency: "NPR" },
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "NP" },
      deliveryTime: from ? { "@type": "ShippingDeliveryTime", transitTime: { "@type": "QuantitativeValue", minValue: Number(from), maxValue: Number(to), unitCode: "DAY" } } : undefined,
    };
  });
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
    url,
    sku: piece.variants.length === 1 ? piece.variants[0].sku : undefined,
    size: piece.sizes.map((s) => s.label),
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
      itemCondition: "https://schema.org/NewCondition",
      shippingDetails: shippingLd(world),
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "NP",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: world.policy.returnDays,
      },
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

/**
 * JSON-LD for the home page: the site and its shops.
 * @param {World} world
 */
export function siteLd(world) {
  const url = `https://${world.host}/`;
  return [{ "@context": "https://schema.org", "@type": "WebSite", name: world.brand.name, alternateName: world.brand.nameNe ?? undefined, url }, ...shopLd(world)];
}

/**
 * JSON-LD for a collection: the pieces on it, in order.
 * @param {import("./contracts.js").CollectionDTO} col
 * @param {World} world
 */
export function collectionLd(col, world) {
  const base = `https://${world.host}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: col.name,
    description: col.description ?? undefined,
    url: `${base}/collection/${col.slug}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: col.pieces.length,
      itemListElement: col.pieces.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: `${base}/piece/${p.slug}` })),
    },
  };
}

/**
 * JSON-LD for one kind of clothes: the pieces on its page, in order.
 * @param {{ name: string, pieces: PieceDTO[] }} kind
 * @param {string} path
 * @param {World} world
 */
export function kindLd(kind, path, world) {
  const base = `https://${world.host}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: kind.name,
    url: `${base}${path}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: kind.pieces.length,
      itemListElement: kind.pieces.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: `${base}/piece/${p.slug}` })),
    },
  };
}

/**
 * JSON-LD breadcrumbs, from the shop's door.
 * @param {World} world
 * @param {{ name: string, path: string }[]} trail
 */
export function crumbsLd(world, trail) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: world.brand.name, path: "/" }, ...trail].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `https://${world.host}${c.path}` })),
  };
}

/** @param {string} path */
const escapeXml = (path) => path.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * @param {string} host
 * @param {(string | { path: string, photo: string | null })[]} pages e.g. ["/", { path: "/piece/boxy-tee", photo: "/assets/…webp" }]
 */
export function sitemapXml(host, pages) {
  const whole = (/** @type {string} */ p) => escapeXml(`https://${host}${p}`);
  const urls = pages
    .map((p) => (typeof p === "string" ? { path: p, photo: null } : p))
    .map((p) => `  <url><loc>${whole(p.path)}</loc>${p.photo ? `<image:image><image:loc>${whole(p.photo)}</image:loc></image:image>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
}

/**
 * A demo store (sample photos) stays out of search results. The bag may be crawled:
 * its page says noindex, which a blocked crawler would never read.
 * @param {World} world
 */
export function robotsTxt(world) {
  return world.demo
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://${world.host}/sitemap.xml\n`;
}

/**
 * The tab icon: the shop's initial, in its own colours.
 * @param {World} world
 */
export function iconSvg(world) {
  const board = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${world.tokens.ink}"/>`;
  // the shop's own mark (ADR 0043), checked by the schema to be a path and nothing else
  if (world.brand.mark) return `${board}<path transform="translate(10.9 10.2) scale(.68)" fill="${world.tokens.ground}" fill-rule="evenodd" d="${world.brand.mark}"/></svg>`;
  const letter = escapeXml([...world.brand.name.trim()][0]?.toUpperCase() ?? "");
  return `${board}<text x="32" y="33" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="40" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${world.tokens.ground}">${letter}</text></svg>`;
}
