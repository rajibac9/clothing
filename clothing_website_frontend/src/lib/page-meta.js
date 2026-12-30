/**
 * The title, description and share card of each kind of page (ADR 0032), made from
 * the shop's own data, so a new shop needs no copywriting and no code. An
 * owner's own words always come first. Structured data is in seo.js.
 */

import { sized } from "@/ui/img.js";
import { sellsOnSite } from "./delivery.js";
import { formatNPR } from "./npr.js";
import { toPaisa } from "./money.js";
import { kindHref } from "@/sections/rack/departments.js";

/** @typedef {import("@/worlds/schema.js").World} World */
/** @typedef {import("./contracts.js").PieceDTO} PieceDTO */
/** @typedef {{ url: string, alt: string }} Photo */

/** About what a search result shows. */
const ROOM = 160;

/** Whole sentences, as many as fit. @param {(string | null | undefined | false)[]} parts */
export function describe(parts) {
  let out = "";
  for (const p of parts) {
    const words = p ? p.trim() : "";
    if (!words) continue;
    const next = out ? `${out} ${words}` : words;
    if (out && next.length > ROOM) continue;
    out = next;
  }
  return out;
}

/** "Jackets, tees and shoes". @param {string[]} words */
const list = (words) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** @param {World} world */
function cash(world) {
  const zones = world.delivery?.zones ?? [];
  const cod = zones.filter((z) => z.cod);
  if (!cod.length) return null;
  return cod.length === zones.length ? "Cash on delivery." : `Cash on delivery in ${cod[0].label}.`;
}

/** The cheapest of some pieces. @param {{ price: string }[]} pieces */
const lowest = (pieces) => pieces.reduce((/** @type {string | null} */ low, p) => (low === null || toPaisa(p.price) < toPaisa(low) ? p.price : low), null);

/** @param {{ image?: import("./contracts.js").Img | null, images?: import("./contracts.js").Img[], cutout?: import("./contracts.js").Cutout | null, name: string } | null | undefined} piece @returns {Photo | null} */
export function photoOf(piece) {
  const img = piece?.image ?? piece?.images?.[0] ?? piece?.cutout;
  return img && piece ? { url: sized(img.url, 1200), alt: img.alt || piece.name } : null;
}

/**
 * @param {World} world
 * @param {{ title: string, whole?: boolean, description: string, path: string, image?: Photo | null }} page
 *   whole = the title as it is; otherwise the shop's name follows it
 * @returns {import("next").Metadata}
 */
export function pageMeta(world, { title, whole = false, description, path, image = null }) {
  const name = world.brand.name;
  const shown = whole ? title : `${title} · ${name}`;
  return {
    title: { absolute: shown },
    description,
    alternates: { canonical: path },
    // a page's own openGraph replaces the layout's, so it is whole here
    openGraph: { type: "website", siteName: name, locale: "en_NP", url: path, title: shown, description, images: image ? [image] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title: shown, description, images: image ? [image] : undefined },
  };
}

/** @param {World} world @param {string[]} kinds what it sells, in the shop's order @param {Photo | null} image */
export function homeMeta(world, kinds, image) {
  const { name } = world.brand;
  const { city } = world.locations[0];
  const sells = kinds.slice(0, 5).map((k, i) => (i ? k.toLowerCase() : k));
  return pageMeta(world, {
    title: `${name} · Clothes shop in ${city}`,
    whole: true,
    description: describe([world.coverLine, sells.length ? `${list(sells)} from ${name}, ${city}.` : `Clothes from ${name}, ${city}.`, sellsOnSite(world) ? "Order online." : "Order on WhatsApp.", cash(world)]),
    path: "/",
    image,
  });
}

/** @param {World} world @param {import("./contracts.js").CollectionDTO} col */
export function collectionMeta(world, col) {
  const from = lowest(col.pieces);
  const n = col.pieces.length;
  return pageMeta(world, {
    title: col.name,
    description: describe([
      col.description,
      from ? `${n} ${n === 1 ? "piece" : "pieces"} from ${formatNPR(from)} at ${world.brand.name}, ${world.locations[0].city}.` : `${col.name} at ${world.brand.name}, ${world.locations[0].city}.`,
      cash(world),
    ]),
    path: `/collection/${col.slug}`,
    image: col.image ? { url: sized(col.image.url, 1200), alt: col.image.alt || col.name } : photoOf(col.pieces.find((p) => p.image || p.cutout)),
  });
}

/** @param {World} world @param {PieceDTO} piece */
export function pieceMeta(world, piece) {
  const img = piece.images[0] ?? piece.cutout;
  const sizes = piece.sizes.map((s) => s.label);
  return pageMeta(world, {
    title: piece.seo.title ?? piece.name,
    // the price is what a link sent on WhatsApp has to say
    description: describe([
      piece.seo.description ?? piece.notes.plinth,
      `${formatNPR(piece.price)}${sizes.length > 1 ? `, sizes ${sizes[0]} to ${sizes.at(-1)}` : ""}.`,
      cash(world),
    ]),
    path: `/piece/${piece.slug}`,
    image: img ? { url: sized(img.url, 1200), alt: img.alt || piece.name } : null,
  });
}

/** @param {World} world */
export function visitMeta(world) {
  const [shop] = world.locations;
  return pageMeta(world, {
    title: `Visit the shop in ${list([...new Set(world.locations.map((l) => l.city))])}`,
    description: describe([`${world.brand.name}, ${shop.street}, ${shop.city}.`, "Opening hours, phone and the way there.", world.delivery?.zones.length ? "Delivery fees and times." : null, cash(world)]),
    path: "/visit",
  });
}

/** @param {World} world @param {{ name: string, pieces: PieceDTO[] }[]} kinds @param {Photo | null} image */
export function shopMeta(world, kinds, image) {
  return pageMeta(world, {
    title: "Shop",
    description: describe([`${list(kinds.slice(0, 5).map((k, i) => (i ? k.name.toLowerCase() : k.name)))} from ${world.brand.name}, ${world.locations[0].city}.`, cash(world)]),
    path: "/shop",
    image,
  });
}

/** @param {World} world @param {import("./rack-data.js").Kind} kind @param {Photo | null} image */
export function kindMeta(world, kind, image) {
  const n = kind.pieces.length;
  return pageMeta(world, {
    title: kind.name,
    description: describe([`${n} ${n === 1 ? "piece" : "pieces"} from ${formatNPR(/** @type {string} */ (lowest(kind.pieces)))} at ${world.brand.name}, ${world.locations[0].city}.`, cash(world)]),
    path: kindHref(kind),
    image,
  });
}

/** @param {World} world */
export function deliveryMeta(world) {
  return pageMeta(world, {
    title: "Delivery and returns",
    description: describe([...(world.delivery?.zones ?? []).map((z) => `${z.label}: ${z.eta}.`), cash(world), `Returns within ${world.policy.returnDays} days.`]),
    path: "/delivery",
  });
}
