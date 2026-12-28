/**
 * NPR money formatting. Prices arrive as decimal strings from the server
 * ("4850.00") and are only ever formatted here, never parsed to floats or
 * summed on the client (the server quote is the authority).
 *
 * Nepal groups digits in lakhs: 1,25,00,000. Grouping is done by hand rather
 * than with Intl because CLDR 47's `en-NP` groups in thousands (12,500,000),
 * and ICU data differs between Node and each browser. Hand grouping gives the
 * same string on the server and every client, so hydration never mismatches.
 * Digits are always Latin.
 */

const DECIMAL = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Group an unsigned integer string in the South Asian style.
 * @param {string} digits e.g. "12500000"
 * @returns {string} e.g. "1,25,00,000"
 */
export function groupLakh(digits) {
  const clean = digits.replace(/^0+(?=\d)/, "");
  if (clean.length <= 3) return clean;
  const head = clean.slice(0, -3);
  const tail = clean.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+$)/g, ",")},${tail}`;
}

/**
 * Format a decimal string as an NPR amount without the currency label.
 * Paisa are shown only when non-zero: "4850.00" → "4,850", "4850.5" → "4,850.50".
 * @param {string} amount Decimal string with at most two fraction digits.
 * @returns {string}
 * @throws {TypeError} When `amount` is not a plain decimal string.
 */
export function formatAmount(amount) {
  const match = typeof amount === "string" ? DECIMAL.exec(amount.trim()) : null;
  if (!match) throw new TypeError(`formatAmount: not a decimal string: ${String(amount)}`);
  const [, sign = "", whole, fraction = ""] = match;
  const paisa = fraction.padEnd(2, "0");
  return `${sign}${groupLakh(whole)}${paisa === "00" ? "" : `.${paisa}`}`;
}

/**
 * Format a decimal string as a price label: "NPR 4,850".
 * @param {string} amount Decimal string from the server.
 * @returns {string}
 */
export function formatNPR(amount) {
  return `NPR ${formatAmount(amount)}`;
}
