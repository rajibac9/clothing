/**
 * WhatsApp order intent (wa.me links). Until the storefront driver exists,
 * this is how a shopper orders: one message per piece (with the chosen size)
 * or one for the whole bag. Messages carry no totals; the shop quotes.
 *
 * The shop's staff type the order into the ERP as a sales order, so a message
 * holds what that form asks for: the item code (SKU), the delivery area, the
 * name and address to fill in, and a reference for "Customer reference", by
 * which the order can be found again (docs/BACKEND_INTEGRATION.md §3.8).
 */

import { formatNPR } from "./npr.js";

/**
 * Normalise a Nepali phone number to wa.me form (country code, digits only).
 * Accepts "+977 981-2345678", "9812345678", "009779812345678".
 * @param {unknown} phone Untrusted input; anything but a valid mobile gives null.
 * @returns {string | null} e.g. "9779812345678", or null when not a valid mobile.
 */
export function normaliseWhatsAppNumber(phone) {
  if (typeof phone !== "string") return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("9")) digits = `977${digits}`;
  return /^9779\d{9}$/.test(digits) ? digits : null;
}

/**
 * Build a wa.me link with a prefilled message.
 * @param {string} phone Shop WhatsApp number.
 * @param {string} text Message body.
 * @returns {string | null} null when the number is invalid (render no link).
 */
export function waLink(phone, text) {
  const number = normaliseWhatsAppNumber(phone);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/**
 * @typedef {{ name: string, size: string | null, colour: string | null, price: string, url: string, sku?: string | null, quantity?: number }} OrderLine
 */

/**
 * Message for one piece.
 * @param {{ brand: string, line: OrderLine }} input
 * @returns {string}
 */
export function pieceMessage({ brand, line }) {
  return [`Namaste ${brand}, I'd like to order:`, describe(line), ...(line.sku ? [`Code ${line.sku}`] : []), line.url].join("\n");
}

/**
 * Message for the whole bag. Lists each line with its own price; no total
 * (prices are never summed on the client).
 * @param {{ brand: string, lines: OrderLine[], reference?: string | null,
 *           delivery?: { label: string, fee: string, eta: string } | null }} input
 *   delivery = the area the shopper chose; without one the message leaves it to fill in
 * @returns {string}
 */
export function bagMessage({ brand, lines, reference = null, delivery = null }) {
  const body = lines.map((line, i) => [`${i + 1}. ${describe(line)}`, ...(line.sku ? [`Code ${line.sku}`] : []), line.url].join("\n   "));
  const order = [
    delivery ? `Deliver to: ${delivery.label} (${formatNPR(delivery.fee)}, ${delivery.eta})` : "Deliver to:",
    "Name:",
    "Address and landmark:",
    ...(reference ? [`Order reference: ${reference}`] : []),
  ];
  return [`Namaste ${brand}, I'd like to order ${lines.length === 1 ? "this piece" : `these ${lines.length} pieces`}:`, ...body, "", ...order, "", "Please confirm the total and delivery."].join("\n");
}

/** "One size", "Free size", "Onesize": a size there is nothing to choose about. @param {string | null} size */
export const isOneSize = (size) => /^(one|free|uni)[ _-]?size$/i.test(size ?? "");

/** A size as said in a sentence: "size M", but never "size One size". @param {string} size */
export const sizeWords = (size) => (isOneSize(size) ? "one size" : `size ${size}`);

/** @param {OrderLine} line */
function describe(line) {
  const parts = [line.quantity && line.quantity > 1 ? `${line.quantity} × ${line.name}` : line.name];
  if (line.colour) parts.push(line.colour);
  if (line.size) parts.push(sizeWords(line.size));
  parts.push(line.quantity && line.quantity > 1 ? `${formatNPR(line.price)} each` : formatNPR(line.price));
  return parts.join(" · ");
}
