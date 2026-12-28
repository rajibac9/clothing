/**
 * Bag summary, computed on the server from cached pieces and live stock.
 * The client sends only slugs, variant ids and quantities; prices, names and
 * totals come from here, so a tampered bag cannot change a price.
 */

import "server-only";
import { getPiece, getStock } from "./api-server.js";
import { stands } from "./garment-kind.js";
import { sized } from "@/ui/img.js";
import { lineTotal, sum } from "./money.js";

/** Limits that keep the endpoint cheap and the WhatsApp message readable. */
export const BAG_LIMITS = Object.freeze({ lines: 20, quantity: 5 });

/**
 * @typedef {{ piece: string, variant: string, quantity: number }} BagLineInput
 * @typedef {{
 *   piece: string, variant: string, sku: string, name: string, size: string | null, colour: string | null,
 *   photo: { src: string, cut: boolean, stands?: boolean } | null,
 *   quantity: number, asked: number, most: number, unitPrice: string, lineTotal: string,
 *   status: import("./contracts.js").StockStatus, available: number
 * }} BagLine
 * @typedef {{ code: string, label: string, fee: string, eta: string, cod: boolean, grandTotal: string }} BagDelivery
 * @typedef {{ lines: BagLine[], total: string, delivery?: BagDelivery | null,
 *   unavailable: { piece: string, variant: string, name: string | null, size: string | null, reason: "not_found" | "out_of_stock" }[] }} BagSummary
 *
 * `size` is the label a shopper knows ("M"), never the code; `quantity` is never
 * more than `most`, what the shop can sell now, and `asked` is what the bag held.
 * `sku` is what the shop's staff find the piece by; `photo.cut` = background removed, so it can hang; `stands` = it stands instead (ADR 0030).
 */

/**
 * Validate untrusted bag input. Returns readable errors, or the clean lines.
 * @param {unknown} body
 * @returns {{ ok: true, lines: BagLineInput[], zone: string | null } | { ok: false, error: string }}
 */
export function parseBag(body) {
  const lines = /** @type {any} */ (body)?.lines;
  if (!Array.isArray(lines) || lines.length === 0) return { ok: false, error: "lines: non-empty array required" };
  if (lines.length > BAG_LIMITS.lines) return { ok: false, error: `lines: at most ${BAG_LIMITS.lines}` };
  /** @type {BagLineInput[]} */
  const clean = [];
  for (const [i, line] of lines.entries()) {
    const { piece, variant, quantity } = line ?? {};
    if (typeof piece !== "string" || !/^[a-z0-9][a-z0-9-]{0,119}$/.test(piece)) return { ok: false, error: `lines[${i}].piece: bad slug` };
    if (typeof variant !== "string" || !/^[\w-]{1,64}$/.test(variant)) return { ok: false, error: `lines[${i}].variant: bad id` };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > BAG_LIMITS.quantity) {
      return { ok: false, error: `lines[${i}].quantity: 1..${BAG_LIMITS.quantity}` };
    }
    clean.push({ piece, variant, quantity });
  }
  const zone = /** @type {any} */ (body).zone ?? null;
  if (zone !== null && (typeof zone !== "string" || !/^[\w-]{1,40}$/.test(zone))) return { ok: false, error: "zone: bad code" };
  return { ok: true, lines: clean, zone };
}

/**
 * What the shop charges to bring this bag, by the owner's own zones.
 * @param {string} total the bag's own total
 * @param {import("../worlds/schema.js").DeliveryZone[] | undefined} zones
 * @param {string | null} code the area the shopper chose
 * @returns {BagDelivery | null} null when none is chosen, or the shop doesn't have it
 */
export function deliveryFor(total, zones, code) {
  const z = zones?.find((x) => x.code === code);
  return z ? { code: z.code, label: z.label, fee: z.fee, eta: z.eta, cod: z.cod, grandTotal: sum([total, z.fee]) } : null;
}

/**
 * @param {string} host
 * @param {BagLineInput[]} input
 * @returns {Promise<BagSummary>}
 * @throws when the backend can't say what is in stock (never guessed)
 */
export async function summariseBag(host, input) {
  // two sizes of one piece are one question
  const slugs = [...new Set(input.map((l) => l.piece))];
  const answers = new Map(
    await Promise.all(
      slugs.map(async (slug) => /** @type {const} */ ([slug, await Promise.all([getPiece(host, slug), getStock(host, slug)])])),
    ),
  );

  /** @type {BagLine[]} */
  const lines = [];
  /** @type {BagSummary["unavailable"]} */
  const unavailable = [];
  for (const { piece: slug, variant: variantId, quantity: asked } of input) {
    const [piece, stock] = answers.get(slug) ?? [null, null];
    const variant = piece?.variants.find((v) => v.id === variantId);
    const live = stock?.variants[variantId];
    const size = piece?.sizes.find((s) => s.code === variant?.size)?.label ?? variant?.size ?? null;
    if (!piece || !variant || !live) {
      unavailable.push({ piece: slug, variant: variantId, name: piece?.name ?? null, size, reason: "not_found" });
      continue;
    }
    if (live.status === "out_of_stock" && !piece.preorder) {
      unavailable.push({ piece: slug, variant: variantId, name: piece.name, size, reason: "out_of_stock" });
      continue;
    }
    const most = piece.preorder ? BAG_LIMITS.quantity : Math.min(BAG_LIMITS.quantity, live.available);
    const quantity = Math.min(asked, most);
    lines.push({
      piece: slug,
      variant: variantId,
      sku: variant.sku,
      name: piece.name,
      photo: photoOf(piece),
      size,
      colour: piece.colours.find((c) => c.code === variant.colour)?.name ?? variant.colour,
      quantity,
      asked,
      most,
      unitPrice: live.price,
      lineTotal: lineTotal(live.price, quantity),
      status: live.status,
      available: live.available,
    });
  }

  return { lines, total: sum(lines.map((l) => l.lineTotal)), unavailable };
}

/** The garment as it is shown small. @param {import("./contracts.js").PieceDTO} piece @returns {BagLine["photo"]} */
function photoOf(piece) {
  const cut = piece.cutout;
  if (cut) return { src: cut.small ?? sized(cut.url, 400), cut: true, stands: stands(piece) };
  const photo = piece.images[0];
  return photo ? { src: sized(photo.url, 400), cut: false } : null;
}
