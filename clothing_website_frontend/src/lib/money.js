/**
 * Exact money arithmetic for the SERVER (bag summary). Amounts are decimal
 * strings; maths happens in integer paisa with BigInt, so there is no float
 * rounding. The client never imports this: it only formats server totals.
 */

import "server-only";

const DECIMAL = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * @param {string} amount Non-negative decimal string, ≤ 2 fraction digits.
 * @returns {bigint} Paisa.
 * @throws {TypeError} On anything else.
 */
export function toPaisa(amount) {
  const m = typeof amount === "string" ? DECIMAL.exec(amount) : null;
  if (!m) throw new TypeError(`toPaisa: not a decimal string: ${String(amount)}`);
  return BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
}

/**
 * @param {bigint} paisa
 * @returns {string} e.g. 485050n → "4850.50"
 */
export function fromPaisa(paisa) {
  const sign = paisa < 0n ? "-" : "";
  const abs = paisa < 0n ? -paisa : paisa;
  return `${sign}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

/**
 * @param {string} unitPrice
 * @param {number} quantity Positive integer.
 * @returns {string}
 */
export function lineTotal(unitPrice, quantity) {
  return fromPaisa(toPaisa(unitPrice) * BigInt(quantity));
}

/**
 * @param {string[]} amounts
 * @returns {string}
 */
export function sum(amounts) {
  return fromPaisa(amounts.reduce((acc, a) => acc + toPaisa(a), 0n));
}
