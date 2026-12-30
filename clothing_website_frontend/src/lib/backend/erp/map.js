/**
 * ERP JSON → contract DTOs. Pure functions; whitelist only.
 *
 * Every DTO field is built here by name. Backend fields that are not read
 * here (cost_price, on_hand_quantity, reserved_quantity, reorder_level,
 * warehouses[], warehouse_name, …) cannot reach a page.
 */

import { stockOf } from "../../contracts.js";
import { googleDirections } from "../../maps.js";
import { isMark } from "../../../worlds/schema.js";
import { validatePieceMeta } from "./meta.js";

const SIZE_CODES = new Set(["size"]);
const COLOUR_CODES = new Set(["color", "colour"]);
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Normalise a backend decimal ("1500.0000") to 2 places ("1500.00").
 * Sub-paisa precision or negatives are invalid prices → null.
 * @param {unknown} value
 * @returns {string | null}
 */
export function dec2(value) {
  if (typeof value !== "string") return null;
  const m = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!m) return null;
  const frac = m[2] ?? "";
  if (/[1-9]/.test(frac.slice(2))) return null;
  return `${BigInt(m[1])}.${frac.slice(0, 2).padEnd(2, "0")}`;
}

/** @param {string} a @param {string} b decimal strings with 2 places */
const lessThan = (a, b) => BigInt(a.replace(".", "")) < BigInt(b.replace(".", ""));

/**
 * Parse a stock decimal ("5.0000") to a whole number of pieces.
 * @param {unknown} value
 */
const quantity = (value) => (typeof value === "string" || typeof value === "number" ? Math.floor(Number(value)) : 0);

/**
 * Media URL → a path on the store's own address (`/media/…`), which
 * src/app/media streams from MEDIA_ORIGIN. Same origin is what lets the 3D
 * rail use the photos, and it keeps the ERP's address out of the page. Only
 * `/media/` paths, root-relative or on MEDIA_ORIGIN, pass; anything else is dropped.
 * @param {unknown} url
 * @param {string} mediaOrigin e.g. "https://erp.example.com.np"
 * @returns {string | null}
 */
export function mediaUrl(url, mediaOrigin) {
  if (typeof url !== "string" || url === "") return null;
  try {
    const origin = new URL(mediaOrigin).origin;
    const u = new URL(url, origin); // also resolves "..", so what is checked is what is fetched
    return u.origin === origin && u.pathname.startsWith("/media/") ? u.pathname : null;
  } catch {
    return null;
  }
}

/** ProductImage.role → the caption that says the same today. A plain "photo" and an unknown role leave it to the caption. */
const ROLES = new Map([["front", "cutout"], ["back", "cutout-back"], ["shadow", "cutout-shadow"], ["detail", "detail"], ["worn", "worn"]]);

/**
 * Split ProductImage rows by the alt-text convention: "cutout: …", "detail: …",
 * "cutout-back:" for the same garment from behind, and "cutout-shadow:" for
 * the soft wall shadow made with a cut-out. Helper
 * files ("cutout-small:", or any later "cutout-…:") are never shown as photos.
 * "worn:" is somebody in the piece, cut out head to toe: an ordinary photo that can also
 * stand in the line the home opens with (ADR 0042).
 * A row that says its own `role` needs no such caption (CHANGES_FOR_BACKEND.md, change 1).
 * @param {any[]} rows ProductImage: { image_url, alt_text, sort_order, is_primary, role? }
 * @param {string} mediaOrigin
 * @param {string} name Fallback alt text.
 * @param {import("./meta.js").PieceMeta["media"]} media
 */
export function mapImages(rows, mediaOrigin, name, media) {
  /** @type {import("../../contracts.js").Img[]} */
  const images = [];
  /** @type {import("../../contracts.js").Img[]} */
  const details = [];
  /** @type {import("../../contracts.js").Img | null} */
  let cutoutImg = null;
  /** @type {string | null} */
  let shadow = null;
  /** @type {string | null} */
  let back = null;
  /** @type {import("../../contracts.js").Worn | null} */
  let worn = null;

  const sorted = [...(Array.isArray(rows) ? rows : [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  for (const row of sorted) {
    const url = mediaUrl(row.image_url, mediaOrigin);
    if (!url) continue;
    const alt = typeof row.alt_text === "string" ? row.alt_text : "";
    const tag = /^(cutout(?:-[a-z]+)?|detail|worn):\s*/i.exec(alt);
    const cleanAlt = (tag ? alt.slice(tag[0].length) : alt).trim() || name;
    const kind = ROLES.get(row.role) ?? tag?.[1].toLowerCase();
    if (kind === "cutout") cutoutImg ??= { url, alt: cleanAlt, w: null, h: null, role: "cutout" };
    else if (kind === "cutout-shadow") shadow ??= url;
    else if (kind === "cutout-back") back ??= url;
    else if (kind?.startsWith("cutout-")) continue;
    else if (kind === "detail") details.push({ url, alt: cleanAlt, w: null, h: null, role: "detail", caption: cleanAlt });
    else {
      images.push({ url, alt: cleanAlt, w: null, h: null, role: images.length === 0 ? "front" : "other" });
      if (kind === "worn") worn ??= images[images.length - 1];
    }
  }

  const metaCutout = mediaUrl(media.cutoutUrl, mediaOrigin);
  /** @type {import("../../contracts.js").Cutout | null} */
  const cutout =
    metaCutout || cutoutImg
      ? {
          ...(cutoutImg ?? { alt: name, w: null, h: null, role: /** @type {const} */ ("cutout") }),
          url: /** @type {string} */ (metaCutout ?? cutoutImg?.url),
          shadow: mediaUrl(media.cutoutShadowUrl, mediaOrigin) ?? shadow,
          back,
          lightSide: media.lightSide,
          hookTipY: media.hookTipY,
          aspect: null,
        }
      : null;
  return { images, details, cutout, worn };
}

/**
 * @typedef {{ ecommerce: { enabled: boolean, auto_publish_products: boolean, require_publish_approval: boolean },
 *             tax: { tax_enabled: boolean } }} StoreSettings
 */

/**
 * Why a product must not be shown, or null when it may. The same words as the
 * backend's `hidden_reason` (apps/storefront/services/catalogue.py).
 * Publish filter (§3.3) + tax-inclusive rule (§3.5) + price sanity.
 * @param {any} product ProductSerializer JSON
 * @param {StoreSettings} settings
 * @param {import("./meta.js").PieceMeta} meta
 * @returns {string | null}
 */
export function hiddenReason(product, settings, meta) {
  if (product.status !== "active") return "Its status is not Active.";
  if (!settings.ecommerce.auto_publish_products) {
    if (!meta.published) return '"Show on the website" is switched off.';
    if (settings.ecommerce.require_publish_approval && !meta.approved) return "Somebody still has to approve it.";
  }
  if (settings.tax.tax_enabled && product.tax_inclusive !== true) return "Its price does not include VAT.";
  if (dec2(product.selling_price) === null) return "Its price has less than one paisa in it.";
  if (typeof product.slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,119}$/.test(product.slug)) return "Its web address has letters the website cannot use.";
  if (product.has_variants === false) return "It has no sizes yet.";
  return null;
}

/**
 * A product attribute's value as text ("Fabric" → "100% cotton"), or null.
 * @param {any} product
 * @param {string} code attribute_code, e.g. "fabric"
 * @returns {string | null}
 */
function attributeText(product, code) {
  const row = (Array.isArray(product.attributes) ? product.attributes : []).find((/** @type {any} */ a) => a?.attribute_code === code);
  const value = Array.isArray(row?.value) ? row.value.filter((/** @type {unknown} */ v) => typeof v === "string").join(", ") : row?.value;
  return typeof value === "string" ? plainText(value, 200) : null;
}

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/**
 * Owner text as plain text: tags out, spaces tidied, cut at a word.
 * @param {unknown} value
 * @param {number} max
 * @returns {string | null}
 */
export function plainText(value, max) {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<\s*(?:br|\/p|\/li|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, e) => ENTITIES[/** @type {keyof typeof ENTITIES} */ (e)])
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
  if (text.length <= max) return text || null;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

/**
 * Size / colour option codes of a variant's attribute rows.
 * @param {any[]} attributes [{ attribute_code, option_code, option_value }]
 */
function axesOf(attributes) {
  const rows = Array.isArray(attributes) ? attributes : [];
  return {
    size: rows.find((a) => SIZE_CODES.has(String(a.attribute_code).toLowerCase())) ?? null,
    colour: rows.find((a) => COLOUR_CODES.has(String(a.attribute_code).toLowerCase())) ?? null,
  };
}

const LETTERS = ["xxs", "xs", "s", "m", "l", "xl", "xxl", "2xl", "xxxl", "3xl", "4xl", "5xl"];

const rank = (/** @type {string} */ s) => LETTERS.indexOf(s.trim().toLowerCase());
const NUMBER = /^\s*\d+(?:[.,]5)?\s*$/;

/**
 * @param {string} a @param {string} b size labels
 * @returns {number}
 */
function compareSizes(a, b) {
  if (rank(a) >= 0 && rank(b) >= 0) return rank(a) - rank(b);
  return a.localeCompare(b, "en", { numeric: true });
}

/**
 * Variants from the matrix (pinned to the e-commerce warehouse), with dye hex
 * from the variants endpoint metadata. Inactive variants are dropped.
 * @param {any} matrix get_product_variant_matrix() output
 * @param {any[]} variantRows ProductVariantSerializer rows (for metadata only)
 */
export function mapVariants(matrix, variantRows) {
  const metaById = new Map((Array.isArray(variantRows) ? variantRows : []).map((v) => [v.id, v.metadata]));
  const rows = (Array.isArray(matrix?.variants) ? matrix.variants : []).filter((/** @type {any} */ v) => v.is_effectively_active === true);

  /** @type {import("../../contracts.js").VariantDTO[]} */
  const variants = [];
  /** @type {Map<string, import("../../contracts.js").ColourOpt>} */
  const colours = new Map();
  const usedSizes = new Set();

  for (const v of rows) {
    const price = dec2(v.effective_selling_price);
    if (!price) continue;
    const { size, colour } = axesOf(v.attributes);
    const compareRaw = dec2(v.effective_compare_at_price);
    if (size) usedSizes.add(size.option_code);
    if (colour && !colours.has(colour.option_code)) colours.set(colour.option_code, { code: colour.option_code, name: colour.option_value, hex: null });
    if (colour) {
      const hex = metaById.get(v.id)?.storefront?.color_hex;
      const opt = colours.get(colour.option_code);
      if (opt && !opt.hex && typeof hex === "string" && HEX.test(hex)) opt.hex = hex.toLowerCase();
    }
    variants.push({
      id: String(v.id),
      sku: String(v.sku),
      size: size?.option_code ?? null,
      colour: colour?.option_code ?? null,
      price,
      compareAt: compareRaw && lessThan(price, compareRaw) ? compareRaw : null,
      ...stockOf(quantity(v.available_quantity)),
    });
  }

  // Smallest first. Shoe sizes and S M L have one order, whatever the ERP says: a size
  // a shop adds later lands after all the presets there (37, 39, 36, 38). Anything else
  // ("Petite", "6-12 months") keeps the owner's sort_order. The matrix itself lists
  // variants by SKU, which is no order at all.
  const sizeAxis = (Array.isArray(matrix?.axes) ? matrix.axes : []).find((/** @type {any} */ a) => SIZE_CODES.has(String(a.code).toLowerCase()));
  /** @type {{ code: string, value: string, sort_order?: number }[]} */
  const options = [...(sizeAxis?.options ?? [])].filter((/** @type {any} */ o) => usedSizes.has(o.code));
  const plain = [(/** @type {string} */ s) => NUMBER.test(s), (/** @type {string} */ s) => rank(s) >= 0].some((is) => options.every((o) => is(String(o.value))));
  /** @type {import("../../contracts.js").SizeOpt[]} */
  const sizes = options
    .sort((a, b) => (plain ? 0 : (a.sort_order ?? 0) - (b.sort_order ?? 0)) || compareSizes(String(a.value), String(b.value)))
    .map((/** @type {any} */ o) => ({ code: String(o.code), label: String(o.value) }));

  const place = new Map(sizes.map((s, i) => [s.code, i]));
  variants.sort((a, b) => (place.get(a.size ?? "") ?? 0) - (place.get(b.size ?? "") ?? 0));
  return { variants, sizes, colours: [...colours.values()] };
}

/**
 * @param {{ product: any, matrix: any, variantRows: any[], category: { slug: string, name: string } | null,
 *           mediaOrigin: string, settings: StoreSettings }} input
 * @returns {{ piece: import("../../contracts.js").PieceDTO | null, reason: string | null, problems: string[] }}
 */
export function mapPiece({ product, matrix, variantRows, category, mediaOrigin, settings }) {
  const { meta, problems } = validatePieceMeta(product.metadata);
  const reason = hiddenReason(product, settings, meta);
  if (reason) return { piece: null, reason, problems };

  const { variants, sizes, colours } = mapVariants(matrix, variantRows);
  if (variants.length === 0) return { piece: null, reason: "no active variants with a valid price", problems };

  const productPrice = /** @type {string} */ (dec2(product.selling_price));
  const lowest = variants.reduce((min, v) => (lessThan(v.price, min) ? v.price : min), variants[0].price);
  const price = variants.some((v) => v.price === productPrice) ? productPrice : lowest;
  const compare = dec2(product.compare_at_price);
  const { images, details, cutout, worn } = mapImages(product.images, mediaOrigin, product.name, meta.media);
  // the storefront note first, then what the ERP's own product form already holds
  const short = plainText(product.short_description, 600);
  const long = plainText(product.description, 3000);
  const composition = meta.fabric?.composition ?? attributeText(product, "fabric");
  const profile = meta.fit?.profile ?? attributeText(product, "fit");

  return {
    reason: null,
    problems,
    piece: {
      id: String(product.id),
      slug: product.slug,
      name: String(product.name),
      nameNe: meta.nameNe,
      kind: meta.kind,
      collection: category,
      price,
      compareAt: compare && lessThan(price, compare) ? compare : null,
      taxInclusive: true,
      images,
      cutout,
      worn,
      details,
      sizes,
      colours,
      variants,
      preorder: meta.allowPreorder,
      notes: {
        plinth: meta.plinth ?? short,
        about: long,
        care: meta.care,
        fabric: composition || meta.fabric ? { composition, gsm: meta.fabric?.gsm ?? null, origin: meta.fabric?.origin ?? null } : null,
        fit: profile || meta.fit
          ? { profile, modelNote: meta.fit?.modelNote ?? null, sizeTipOut: meta.fit?.sizeTipOut ?? null, chart: meta.fit?.chart ?? null }
          : null,
      },
      media: {
        turntableUrl: mediaUrl(meta.media.turntableUrl, mediaOrigin),
        reelHlsUrl: mediaUrl(meta.media.reelHlsUrl, mediaOrigin),
        clipUrl: mediaUrl(meta.media.clipUrl, mediaOrigin),
      },
      seo: { ...meta.seo, description: meta.seo.description ?? plainText(product.short_description || product.description, 160) },
    },
  };
}

/**
 * Collection row for a product already known to be visible.
 * @param {any} product
 * @param {string} mediaOrigin
 * @returns {import("../../contracts.js").PieceSummary}
 */
export function mapSummary(product, mediaOrigin) {
  const { meta } = validatePieceMeta(product.metadata);
  const { images, cutout, worn } = mapImages(product.images, mediaOrigin, product.name, meta.media);
  const price = /** @type {string} */ (dec2(product.selling_price));
  const compare = dec2(product.compare_at_price);
  return {
    id: String(product.id),
    slug: product.slug,
    name: String(product.name),
    nameNe: meta.nameNe,
    kind: meta.kind,
    price,
    compareAt: compare && lessThan(price, compare) ? compare : null,
    image: images[0] ?? null,
    cutout,
    worn,
  };
}

/**
 * Live stock from a warehouse-pinned matrix.
 * @param {any} matrix
 * @param {string} asOf ISO time
 * @returns {import("../../contracts.js").StockDTO}
 */
export function mapStock(matrix, asOf) {
  const { variants } = mapVariants(matrix, []);
  return {
    asOf,
    variants: Object.fromEntries(variants.map((v) => [v.id, { available: v.available, status: v.status, price: v.price }])),
  };
}

/**
 * Raw world for validateWorld(): ERP records + Tenant.settings.fashion_space.
 * Missing owner data stays missing (validateWorld reports it); nothing is guessed.
 * Branches appear as shops only when they have hours in fashion_space.
 * @param {{ host: string, tenant: any, business: any, settingsBusiness: any, ecommerce: any, tax?: any, branches: any[],
 *           mediaOrigin: string }} input
 * @returns {Record<string, unknown>}
 */
export function mapWorld({ host, tenant, business, settingsBusiness, ecommerce, tax, branches, mediaOrigin }) {
  const fs = tenant?.settings?.fashion_space ?? {};
  const hours = fs.hours && typeof fs.hours === "object" ? fs.hours : {};
  const locMeta = fs.locations && typeof fs.locations === "object" ? fs.locations : {};

  const locations = (Array.isArray(branches) ? branches : [])
    .filter((b) => b.is_active === true && typeof b.code === "string" && b.code in hours)
    .sort((a, b) => Number(b.is_default) - Number(a.is_default))
    .map((b) => {
      const extra = locMeta[b.code] ?? {};
      const lat = Number(b.latitude);
      const lng = Number(b.longitude);
      return {
        code: b.code,
        name: b.name,
        street: [b.address_line_1, b.address_line_2].filter(Boolean).join(", "),
        city: b.city,
        frontage: extra.frontage,
        landmark: extra.landmark ?? null,
        shopFrontPhoto: mediaUrl(extra.shop_front_photo, mediaOrigin),
        phone: extra.phone ?? b.phone ?? null,
        mapUrl: b.latitude && b.longitude && Number.isFinite(lat) && Number.isFinite(lng)
          ? googleDirections(`${lat},${lng}`)
          : null,
      };
    });

  return {
    host,
    brand: { name: settingsBusiness?.display_name || tenant?.name, nameNe: fs.brand?.name_ne ?? null, mark: isMark(fs.brand?.mark) ? fs.brand.mark : null },
    archetype: fs.archetype,
    tokens: fs.tokens,
    story: fs.story ?? "b-shutter",
    scene: fs.scene,
    since: fs.since ?? null,
    coverLine: fs.cover_line ?? null,
    colophon: fs.colophon ?? null,
    contact: {
      whatsapp: fs.contact?.whatsapp,
      viber: fs.contact?.viber ?? null,
      orderChannel: fs.contact?.order_channel ?? "whatsapp",
      email: settingsBusiness?.support_email || tenant?.email || null,
    },
    heroPiece: fs.hero_piece ?? null,
    delivery: Array.isArray(fs.delivery?.zones)
      ? {
          zones: fs.delivery.zones.map((/** @type {any} */ z) => ({
            code: z?.code, label: z?.label, labelNe: z?.label_ne ?? null, short: z?.short ?? null,
            fee: z?.fee, eta: z?.eta, cod: z?.cod, byArea: z?.by_area === true,
          })),
        }
      : undefined,
    policy: { returnDays: fs.policy?.return_days, complaintsPhone: fs.policy?.complaints_phone ?? null },
    locations,
    hours: Object.fromEntries(locations.map((l) => [l.code, hours[l.code]])),
    closures: Object.fromEntries(
      locations
        .filter((l) => Array.isArray(fs.closures?.[l.code]))
        .map((l) => [l.code, fs.closures[l.code].map((/** @type {any} */ c) => ({ date: c?.date, label: c?.label }))]),
    ),
    rooms: { atelier: { enabled: fs.rooms?.atelier?.enabled === true } },
    secrets: { enabled: fs.secrets?.enabled === true, items: fs.secrets?.items },
    // a shop that charges no VAT must not claim its prices include it
    commerce: { enabled: ecommerce?.enabled === true, vat: tax?.tax_enabled !== false },
    legal: {
      name: tenant?.legal_name || tenant?.name,
      pan: business?.tax_number || null,
      docscpNo: fs.legal?.docscp_no ?? null,
    },
  };
}
